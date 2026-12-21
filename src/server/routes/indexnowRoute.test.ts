import express from 'express';
import type { AddressInfo } from 'net';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// seen-indexnow-task.md: /api/cron/indexnow, called by .github/workflows/blog-rebuild-sweep.yml after the sweep.
vi.mock('../logger.ts', () => ({ logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() } }));

import { registerIndexNowRoute, type IndexNowDeps } from './indexnowRoute';

const SITEMAP = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://www.seentech.io/</loc><lastmod>2026-12-09</lastmod></url>
  <url><loc>https://www.seentech.io/blog/new</loc><lastmod>2026-12-14</lastmod></url>
</urlset>`;

let saved: Array<Record<string, string | null>> = [];
let kept: Record<string, string | null> = {};
let production = true;
let indexNowStatus = 202;
const calls: string[] = [];
const deps: IndexNowDeps = {
  production: () => production,
  fetchImpl: (async (url: string) => {
    calls.push(String(url));
    if (String(url).endsWith('/sitemap.xml')) return new Response(SITEMAP, { status: 200 });
    return new Response(null, { status: indexNowStatus });
  }) as unknown as typeof fetch,
  readSent: async () => kept,
  saveSent: async (map) => { saved.push(map); },
};

let base = '';
let server: ReturnType<express.Express['listen']>;
beforeAll(async () => {
  const app = express();
  registerIndexNowRoute(app, deps);
  await new Promise<void>((r) => { server = app.listen(0, () => r()); });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => server.close());
beforeEach(() => { saved = []; kept = {}; production = true; indexNowStatus = 202; calls.length = 0; vi.stubEnv('CRON_SECRET', 'test-cron-secret'); });
afterEach(() => vi.unstubAllEnvs());

const call = (auth = 'Bearer test-cron-secret') => fetch(`${base}/api/cron/indexnow`, { method: 'POST', headers: { Authorization: auth } });

describe('/api/cron/indexnow', () => {
  it('without the secret: 401, and nothing read or sent', async () => {
    expect((await call('Bearer wrong')).status).toBe(401);
    expect((await call('')).status).toBe(401);
    expect(calls).toEqual([]);
  });

  it('staging sends nothing, ever: skipped', async () => {
    production = false;
    const res = await call();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, skipped: 'not-production' });
    expect(calls).toEqual([]);
  });

  it('the first run sends every link of the live sitemap, and keeps the map once it is taken', async () => {
    const res = await call();
    expect(await res.json()).toEqual({ ok: true, sent: 2 });
    expect(calls).toEqual(['https://www.seentech.io/sitemap.xml', 'https://api.indexnow.org/indexnow']);
    expect(saved).toEqual([{ 'https://www.seentech.io/': '2026-12-09', 'https://www.seentech.io/blog/new': '2026-12-14' }]);
  });

  it('then only the new and the changed; nothing new sends nothing and keeps nothing', async () => {
    kept = { 'https://www.seentech.io/': '2026-12-09', 'https://www.seentech.io/blog/new': '2026-12-14' };
    expect(await (await call()).json()).toEqual({ ok: true, sent: 0 });
    expect(calls).toEqual(['https://www.seentech.io/sitemap.xml']);
    expect(saved).toEqual([]);
  });

  it('a refused request is a 502 with its code (the workflow goes red), and nothing is kept: the next run sends again', async () => {
    indexNowStatus = 429;
    const res = await call();
    expect(res.status).toBe(502);
    expect(await res.json()).toMatchObject({ ok: false, status: 429 });
    expect(saved).toEqual([]);
  });
});
