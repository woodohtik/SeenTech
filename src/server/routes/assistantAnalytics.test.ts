import { describe, it, expect, vi, beforeEach } from 'vitest';

const rpc = vi.fn();
const insert = vi.fn(async (..._a: any[]) => ({ error: null as any }));
const upsert = vi.fn(async (..._a: any[]) => ({ error: null as any }));
const updateEq = vi.fn(async (..._a: any[]) => ({ error: null as any }));
const single = vi.fn(async () => ({ data: { usd_to_sar: 3.75 }, error: null }));
vi.mock('../supabase-admin.ts', () => ({
  supabaseAdmin: {
    rpc: (...a: any[]) => rpc(...a),
    from: (table: string) => ({
      insert: (row: any) => insert(table, row),
      upsert: (row: any, o: any) => upsert(table, row, o),
      update: (row: any) => ({ eq: (k: string, v: string) => updateEq(table, row, k, v) }),
      select: () => ({ eq: () => ({ maybeSingle: single }) }),
    }),
  },
}));
vi.mock('../logger.ts', () => ({ logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn() } }));

import { parsePeriod, parsePrice, parseBill, parseRate, registerAssistantAnalyticsRoutes } from './assistantAnalytics';

// seen-assistant-admin-task.md, phase 2: the routes the assistant centre reads and writes. The super admin only
// (criterion 11: a shop's owner or the support team gets 403 from every one of them).

describe('what the routes take', () => {
  it('a period of days, a shop or every shop', () => {
    expect(parsePeriod({ from: '2026-12-01', to: '2026-12-29' })).toEqual({ from: '2026-12-01', to: '2026-12-29', tenant: null });
    expect(parsePeriod({ from: '2026-12-01', to: '2026-12-29', tenant: 'ae100000-0000-4000-8000-000000000001' })?.tenant).toBe('ae100000-0000-4000-8000-000000000001');
    expect(parsePeriod({ from: '2026-12-29', to: '2026-12-01' })).toBeNull();
    expect(parsePeriod({ from: '2026-1-1', to: '2026-12-29' })).toBeNull();
    expect(parsePeriod({ from: '2025-01-01', to: '2026-12-29' })).toBeNull(); // over 400 days
    expect(parsePeriod({ from: '2026-12-01', to: '2026-12-29', tenant: "x' or 1=1" })).toBeNull();
  });

  it('a price: a known provider, a model name, a start day, and dollars per million', () => {
    expect(parsePrice({ provider: 'gemini', model: 'gemini-3.6-flash', effectiveFrom: '2027-02-01', inputUsd: 1.5, cachedUsd: 0.15, outputUsd: 7.5 })).toEqual({
      provider: 'gemini', model: 'gemini-3.6-flash', effective_from: '2027-02-01', input_usd: 1.5, cached_usd: 0.15, audio_usd: null, output_usd: 7.5, source: null,
    });
    expect(parsePrice({ provider: 'nope', model: 'm', effectiveFrom: '2027-02-01', inputUsd: 1, outputUsd: 1 })).toBeNull();
    expect(parsePrice({ provider: 'gemini', model: 'a b<script>', effectiveFrom: '2027-02-01', inputUsd: 1, outputUsd: 1 })).toBeNull();
    expect(parsePrice({ provider: 'gemini', model: 'm', effectiveFrom: '2027-02-01', inputUsd: -1, outputUsd: 1 })).toBeNull();
    expect(parsePrice({ provider: 'gemini', model: 'm', effectiveFrom: '2027-02-01', inputUsd: 1 })).toBeNull();
  });

  it('a bill: a month and dollars', () => {
    expect(parseBill({ month: '2026-11', provider: 'gemini', amountUsd: 7.4 })).toEqual({ month: '2026-11-01', provider: 'gemini', amount_usd: 7.4 });
    expect(parseBill({ month: '2026-13', provider: 'gemini', amountUsd: 7.4 })).toBeNull();
    expect(parseBill({ month: '2026-11', provider: 'gemini', amountUsd: 'سبعة' })).toBeNull();
  });

  it('the exchange rate: above 0, under 100', () => {
    expect(parseRate({ usdToSar: 3.75 })).toBe(3.75);
    expect(parseRate({ usdToSar: 0 })).toBeNull();
    expect(parseRate({ usdToSar: '3.75' })).toBeNull();
  });
});

/** The routes registered on a stand-in app, run through their own middleware. */
function routes() {
  const list: { method: string; path: string; chain: any[] }[] = [];
  const app: any = {};
  for (const m of ['get', 'post', 'put', 'patch', 'delete']) app[m] = (path: string, ...chain: any[]) => list.push({ method: m, path, chain });
  registerAssistantAnalyticsRoutes(app);
  return list;
}
async function run(chain: any[], req: any) {
  const res: any = { code: 200, body: undefined, status(c: number) { this.code = c; return this; }, json(b: any) { this.body = b; return this; }, end() { return this; } };
  for (const h of chain) {
    let next = false;
    await h(req, res, () => { next = true; });
    if (!next) break;
  }
  return res;
}
const as = (role: string, extra: any = {}) => ({ query: { from: '2026-12-01', to: '2026-12-29' }, body: { usdToSar: 3.75, month: '2026-11', provider: 'gemini', amountUsd: 7, model: 'm', effectiveFrom: '2027-01-01', inputUsd: 1, outputUsd: 1 }, ...extra, user: { uid: 'u1', email: 'x@example.invalid', role } });

describe('who may use them', () => {
  beforeEach(() => { rpc.mockReset(); rpc.mockResolvedValue({ data: { rows: [] }, error: null }); insert.mockClear(); upsert.mockClear(); updateEq.mockClear(); });

  it('a shop\'s owner and the support team: 403 from every route, nothing read or written', async () => {
    const list = routes();
    expect(list.map((r) => `${r.method} ${r.path}`)).toEqual([
      'get /api/super-admin/assistant-analytics', 'post /api/super-admin/assistant-prices',
      'put /api/super-admin/assistant-bills', 'put /api/super-admin/assistant-rate',
      // phase 4: «ما رد عليها» and the taught answers
      'get /api/super-admin/assistant-unanswered', 'patch /api/super-admin/assistant-unanswered/:id', 'post /api/super-admin/assistant-unanswered/merge',
      'post /api/super-admin/assistant-feedback/:id/unanswered', 'get /api/super-admin/assistant-answers', 'post /api/super-admin/assistant-answers',
      'put /api/super-admin/assistant-answers/:id', 'delete /api/super-admin/assistant-answers/:id',
    ]);
    for (const r of list) {
      // `authenticate` checks the token; past it, the role decides.
      const chain = r.chain.slice(1);
      for (const role of ['owner', 'support_tech', 'sales']) expect((await run(chain, as(role))).code, `${role} ${r.path}`).toBe(403);
    }
    expect(rpc).not.toHaveBeenCalled();
    expect(insert.mock.calls.filter((c: any[]) => c[0] !== 'security_logs')).toHaveLength(0);
    expect(upsert).not.toHaveBeenCalled();
    expect(updateEq).not.toHaveBeenCalled();
  });

  it('the super admin: the period read in one call', async () => {
    const get = routes().find((r) => r.path === '/api/super-admin/assistant-analytics')!;
    const res = await run(get.chain.slice(1), as('super_admin'));
    expect(res.code).toBe(200);
    expect(rpc).toHaveBeenCalledWith('assistant_analytics', { p_from: '2026-12-01', p_to: '2026-12-29', p_tenant: null });
  });

  it('a bill saved and the change logged, with no key in it', async () => {
    const put = routes().find((r) => r.path === '/api/super-admin/assistant-bills')!;
    const res = await run(put.chain.slice(1), as('super_admin'));
    expect(res.code).toBe(200);
    expect(upsert).toHaveBeenCalledWith('assistant_provider_bills', expect.objectContaining({ month: '2026-11-01', provider: 'gemini', amount_usd: 7 }), { onConflict: 'month,provider' });
    expect(insert).toHaveBeenCalledWith('saas_security_logs', expect.objectContaining({ action: 'assistant_bill_saved' }));
  });

  it('the rate: before and after in the log', async () => {
    const put = routes().find((r) => r.path === '/api/super-admin/assistant-rate')!;
    const res = await run(put.chain.slice(1), as('super_admin', { body: { usdToSar: 3.76 } }));
    expect(res.code).toBe(200);
    expect(updateEq).toHaveBeenCalledWith('assistant_settings', { usd_to_sar: 3.76 }, 'id', 'global');
    expect(insert).toHaveBeenCalledWith('saas_security_logs', expect.objectContaining({ action: 'assistant_rate_updated', details: 'usd_to_sar: 3.75 → 3.76' }));
  });

  it('a price that is there already: said in words', async () => {
    insert.mockImplementationOnce(async () => ({ error: { code: '23505', message: 'dup' } }) as any);
    const post = routes().find((r) => r.path === '/api/super-admin/assistant-prices')!;
    const res = await run(post.chain.slice(1), as('super_admin', { body: { provider: 'gemini', model: 'gemini-3.6-flash', effectiveFrom: '2027-01-01', inputUsd: 1.5, outputUsd: 7.5 } }));
    expect(res.code).toBe(409);
    expect(res.body.code).toBe('price_exists');
  });
});
