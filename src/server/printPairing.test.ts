import { beforeEach, describe, expect, it, vi } from 'vitest';

// Print agent fix (1 January 2027): a station that had paired once answered
// hello with pairCode null for ever -- the agent's window read «null» -- so a
// new browser, a cleared one or a tablet could never pair with it again.
type Row = Record<string, any>;
const db: { stations: Row[]; wrong: number } = { stations: [], wrong: 0 };

vi.mock('./supabase-admin.ts', () => {
  const from = (table: string) => {
    const filters: [string, any][] = [];
    let patch: Row | null = null;
    const rows = () => (table === 'print_stations' ? db.stations : []).filter((r) => filters.every(([c, v]) => r[c] === v));
    const q: any = {
      select: () => q, delete: () => q, order: () => q, limit: () => q, lt: () => q,
      eq: (c: string, v: any) => { filters.push([c, v]); return q; },
      update: (p: Row) => { patch = p; return q; },
      insert: async (r: Row) => { db.stations.push({ tenant_id: null, ...r }); return { error: null }; },
      maybeSingle: async () => ({ data: rows()[0] ? { ...rows()[0] } : null }),
      then: (ok: any) => { if (patch) rows().forEach((r) => Object.assign(r, patch)); return Promise.resolve({ data: null, error: null, count: 0 }).then(ok); },
    };
    return q;
  };
  return { supabaseAdmin: { from, rpc: async (fn: string) => { if (fn === 'increment_print_pair_attempt') db.wrong += 1; return { data: 0 }; } } };
});
vi.mock('./middleware/authMiddleware.ts', () => ({ authenticate: (_q: any, _s: any, n: any) => n() }));
vi.mock('./logger.ts', () => ({ logger: { info: () => {}, warn: () => {}, error: () => {} } }));

const routes: Record<string, any> = {};
const call = async (path: string, body: Row, tenantId?: string, params: Row = {}) => {
  const out: any = { status: 200 };
  const res: any = { status: (s: number) => { out.status = s; return res; }, json: (b: any) => { out.body = b; return res; } };
  await routes[path]({ body, params, query: {}, headers: {}, ip: '1.1.1.1', user: tenantId ? { tenantId } : undefined }, res);
  return out;
};
const hello = async (s?: any) => (await call('/api/print/agent/hello', { hostname: 'PC', platform: 'win32', agentVersion: '2.2.0', printers: [], stationId: s?.stationId, agentToken: s?.agentToken })).body;
const pair = (pairCode: string, tenant: string) => call('/api/print/pair', { pairCode }, tenant);

beforeEach(async () => {
  db.stations = []; db.wrong = 0;
  const { registerPrintRelay } = await import('./printRelay');
  const put = (p: string, ...h: any[]) => { routes[p] = h[h.length - 1]; };
  registerPrintRelay({ get: () => {}, post: put, use: () => {}, delete: () => {}, put: () => {} } as any);
});

describe('a station that has paired once', () => {
  it('gets a new code when the agent is opened again, and a second browser of the shop pairs with it', async () => {
    const first = await hello();
    const a = await pair(first.pairCode, 'shop-1');
    const again = await hello(first);
    expect(again.resumed).toBe(true);
    expect(again.pairCode).toMatch(/^[2-9A-Z]{6}$/);
    expect(again.pairCode).not.toBe(first.pairCode);
    const b = await pair(again.pairCode, 'shop-1');
    expect(b.status).toBe(200);
    // The first browser stays paired: the station's client token is the same.
    expect(b.body.clientToken).toBe(a.body.clientToken);
  });

  it('keeps one live code between two hellos (the window and its hidden copy)', async () => {
    const first = await hello();
    await pair(first.pairCode, 'shop-1');
    const shown = (await hello(first)).pairCode;
    expect((await hello(first)).pairCode).toBe(shown);
  });

  it('never pairs with another shop: the same answer as a wrong code, and it counts as a wrong try', async () => {
    const first = await hello();
    await pair(first.pairCode, 'shop-1');
    const code = (await hello(first)).pairCode;
    const other = await pair(code, 'shop-2');
    const wrong = await pair('ZZZZZZ', 'shop-2');
    expect(other.status).toBe(404);
    expect(other.body).toEqual(wrong.body);
    expect(db.wrong).toBe(2);
    expect(db.stations[0].tenant_id).toBe('shop-1');
  });

  it('a code works once, and not after its ten minutes', async () => {
    const first = await hello();
    expect((await pair(first.pairCode, 'shop-1')).status).toBe(200);
    expect((await pair(first.pairCode, 'shop-1')).status).toBe(404);
    const code = (await hello(first)).pairCode;
    db.stations[0].pair_code_expires_at = new Date(Date.now() - 1000).toISOString();
    expect((await pair(code, 'shop-1')).status).toBe(404);
  });
});
