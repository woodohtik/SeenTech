import express from 'express';
import type { AddressInfo } from 'net';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

// seen-leads-sheet-crm-task.md, phase 5: the visitor's reply does not depend on
// the sheet, and the daily run only answers Vercel Cron.
const writes: Array<{ table: string; op: string; row?: any }> = [];
vi.mock('../logger.ts', () => ({
  logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() },
  captureServerException: vi.fn(async () => undefined),
  keepAliveUntil: (p: Promise<unknown>) => { void p; },
}));
vi.mock('../rateLimiter', () => ({ leadsRateLimit: null }));
vi.mock('../supabase-admin.ts', () => {
  const chain = (result: any): any => new Proxy({}, {
    get: (_t, key) => (key === 'then' ? (r: any) => r(result) : key === 'maybeSingle' ? async () => result : () => chain(result)),
  });
  const saved = { id: 'L1', created_at: '2026-12-10T10:00:00Z', updated_at: '2026-12-10T10:00:00Z', source: 'landing_demo', name: 'محل', phone: '0551234567', city: null, business_type: 'mens', interest: null, status: 'new' };
  return {
    supabaseAdmin: {
      from: (table: string) => ({
        select: () => chain({ data: table === 'leads' ? saved : [], error: null }),
        insert: async (row: any) => { writes.push({ table, op: 'insert', row }); return { error: null }; },
        update: (row: any) => { writes.push({ table, op: 'update', row }); return chain({ error: null }); },
        delete: () => chain({ error: null }),
      }),
    },
  };
});

import { registerLeadRoutes } from './leads';
import { cronAuthorized, registerLeadsSyncRoute } from './leadsSync';

const realFetch = globalThis.fetch;
let base = '';
let server: ReturnType<express.Express['listen']>;
beforeAll(async () => {
  const app = express();
  app.use(express.json());
  registerLeadRoutes(app);
  registerLeadsSyncRoute(app);
  await new Promise<void>((r) => { server = app.listen(0, () => r()); });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => server.close());
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); writes.length = 0; });

/** The sheet answers through `sheet`; calls to this test's own server go through. */
function stubSheet(sheet: () => Promise<Response>) {
  const calls: string[] = [];
  vi.stubGlobal('fetch', (url: string, init?: RequestInit) => {
    if (String(url).startsWith(base)) return realFetch(url, init);
    calls.push(String(url));
    return sheet();
  });
  return calls;
}
const demo = { kind: 'landing_demo', name: 'محل الفوز', phone: '0551234567', activity: 'خياطة رجالية' };
const post = (body: unknown) => realFetch(`${base}/api/leads`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

describe('POST /api/leads and the sheet', () => {
  it('the sheet down: the visitor still gets { ok: true }, and the reason is kept on the row', async () => {
    vi.stubEnv('LEADS_SHEET_URL', 'https://script.google.test/exec');
    vi.stubEnv('LEADS_SHEET_SECRET', 'k');
    const calls = stubSheet(async () => new Response('down', { status: 503 }));
    const res = await post(demo);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(calls.length).toBeGreaterThan(0);
    expect(writes.find((w) => w.op === 'update')?.row).toEqual({ sync_error: 'sheet: http 503' });
  });

  it('the sheet up: synced', async () => {
    vi.stubEnv('LEADS_SHEET_URL', 'https://script.google.test/exec');
    vi.stubEnv('LEADS_SHEET_SECRET', 'k');
    stubSheet(async () => new Response(JSON.stringify({ ok: true })));
    expect(await (await post(demo)).json()).toEqual({ ok: true });
    expect(writes.find((w) => w.op === 'update')?.row).toMatchObject({ sync_error: null, synced_at: expect.any(String) });
  });

  it('no keys: saved, nothing sent', async () => {
    vi.stubEnv('LEADS_SHEET_URL', '');
    vi.stubEnv('LEADS_SHEET_SECRET', '');
    const calls = stubSheet(async () => new Response('{}'));
    expect(await (await post(demo)).json()).toEqual({ ok: true });
    expect(calls).toEqual([]);
    expect(writes.map((w) => w.op)).toEqual(['insert']);
  });
});

describe('GET /api/cron/leads-sync', () => {
  it('only with CRON_SECRET', async () => {
    vi.stubEnv('CRON_SECRET', 'cron-k');
    expect((await realFetch(`${base}/api/cron/leads-sync`)).status).toBe(401);
    expect((await realFetch(`${base}/api/cron/leads-sync`, { headers: { Authorization: 'Bearer wrong!' } })).status).toBe(401);
    vi.stubEnv('LEADS_SHEET_URL', '');
    const ok = await realFetch(`${base}/api/cron/leads-sync`, { headers: { Authorization: 'Bearer cron-k' } });
    expect(await ok.json()).toEqual({ ok: true, enabled: false });
  });

  it('no secret set: nobody', () => {
    expect(cronAuthorized('Bearer ', '')).toBe(false);
    expect(cronAuthorized(undefined, 'x')).toBe(false);
    expect(cronAuthorized('Bearer x', 'x')).toBe(true);
  });
});
