import { describe, it, expect, vi, beforeEach } from 'vitest';

// seen-assistant-admin-task.md, phase 3: the settings' routes. The super admin only (criterion 11); a value the
// table would refuse is refused before anything is written; a save logs each field's before and after, and a
// new key is logged as changed, never with the key (criterion 8).
const calls: any[] = [];
const results: Record<string, any> = {};
function chain(table: string) {
  const q: any = {};
  for (const m of ['select', 'eq', 'in', 'order', 'limit', 'update', 'insert', 'upsert']) {
    q[m] = (...a: any[]) => { calls.push([table, m, ...a]); return q; };
  }
  q.maybeSingle = async () => results[table] ?? { data: null, error: null };
  q.then = (ok: any, bad: any) => Promise.resolve(results[`${table}:list`] ?? { data: [], error: null }).then(ok, bad);
  return q;
}
const rpc = vi.fn(async (..._a: any[]) => ({ data: null as any, error: null as any }));
vi.mock('../supabase-admin.ts', () => ({ supabaseAdmin: { from: (t: string) => chain(t), rpc: (...a: any[]) => rpc(...a) } }));
vi.mock('../logger.ts', () => ({ logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn() } }));
vi.mock('../assistantCrypto.ts', () => ({ encryptApiKey: (k: string) => `enc(${k.length})`, decryptApiKey: () => 'k', maskApiKey: () => '••••' }));

const { registerAssistantSettingsCoreRoutes } = await import('./assistantSettings');

function routes() {
  const list: { method: string; path: string; chain: any[] }[] = [];
  const app: any = {};
  for (const m of ['get', 'post', 'put', 'delete']) app[m] = (path: string, ...c: any[]) => list.push({ method: m, path, chain: c });
  registerAssistantSettingsCoreRoutes(app);
  return list;
}
async function run(handlers: any[], req: any) {
  const res: any = { code: 200, body: undefined, headersSent: false, status(c: number) { this.code = c; return this; }, json(b: any) { this.body = b; return this; },
    setHeader() {}, write() {}, end() { return this; } };
  for (const h of handlers) {
    let next = false;
    await h(req, res, () => { next = true; });
    if (!next) break;
  }
  return res;
}
const route = (method: string, path: string) => routes().find((r) => r.method === method && r.path === path)!.chain.slice(1); // past `authenticate`
const as = (role: string, extra: any = {}) => ({ query: {}, params: {}, body: {}, ...extra, user: { uid: 'u1', email: 'a@example.invalid', role } });
const SAVED = { id: 'global', is_enabled: true, active_provider: 'gemini', active_model: 'gemini-3.5-flash-lite', fallback_order: ['groq'], system_prompt: 'p',
  temperature: 0.3, max_tokens: 2000, daily_message_limit: 100, tool_add_item: true, tool_excel_import: true, voice_enabled: false, voice_max_seconds: 120,
  voice_model: null, monthly_budget_sar: null, budget_action: 'alert', usd_to_sar: 3.75 };
const BODY = { isEnabled: true, activeProvider: 'gemini', activeModel: 'gemini-3.5-flash-lite', systemPrompt: 'p', temperature: 0.3, maxTokens: 2000, dailyMessageLimit: 200 };

beforeEach(() => {
  calls.length = 0;
  rpc.mockReset();
  rpc.mockResolvedValue({ data: null, error: null });
  for (const k of Object.keys(results)) delete results[k];
  results['assistant_provider_credentials:list'] = { data: [{ provider_key: 'gemini', is_configured: true, last_test_status: 'success' }], error: null };
  results.assistant_settings = { data: SAVED, error: null };
});

describe('who may use them', () => {
  it('a shop\'s owner, the support team and sales: 403 from every route, nothing read or written', async () => {
    const list = routes();
    expect(list.map((r) => `${r.method} ${r.path}`)).toEqual([
      'get /api/super-admin/assistant-settings', 'put /api/super-admin/assistant-settings',
      'post /api/super-admin/assistant-settings/providers/:providerKey/test',
      'get /api/super-admin/assistant-settings/changes', 'get /api/super-admin/assistant-reconsent', 'get /api/super-admin/assistant-budget',
    ]);
    for (const r of list) {
      for (const role of ['owner', 'support_tech', 'sales']) expect((await run(r.chain.slice(1), as(role, { body: BODY }))).code, `${role} ${r.path}`).toBe(403);
    }
    expect(rpc).not.toHaveBeenCalled();
    expect(calls.filter((c) => c[0] !== 'security_logs')).toEqual([]);
  });
});

describe('saving the settings', () => {
  it('a value the table refuses: 400 with the reason, nothing written', async () => {
    const res = await run(route('put', '/api/super-admin/assistant-settings'), as('super_admin', { body: { ...BODY, voiceMaxSeconds: 300 } }));
    expect(res.code).toBe(400);
    expect(res.body.error).toBe('أطول تسجيل من 10 إلى 120 ثانية');
    expect(calls.filter((c) => c[1] === 'update' || c[1] === 'insert')).toEqual([]);
  });

  it('saved: the new settings written, the fallback order kept, each change logged before and after', async () => {
    const res = await run(route('put', '/api/super-admin/assistant-settings'), as('super_admin', { body: { ...BODY, monthlyBudgetSar: 60, budgetAction: 'stop', toolAddItem: false } }));
    expect(res.code).toBe(200);
    const update = calls.find((c) => c[0] === 'assistant_settings' && c[1] === 'update')[2];
    expect(update).toMatchObject({ daily_message_limit: 200, monthly_budget_sar: 60, budget_action: 'stop', tool_add_item: false });
    expect(update.fallback_order).toEqual(['groq']); // not sent by the page: kept
    const logged = calls.find((c) => c[0] === 'assistant_settings_changes' && c[1] === 'insert')[2];
    expect(logged).toEqual([
      { changed_by: 'a@example.invalid', field: 'budget_action', old_value: 'alert', new_value: 'stop' },
      { changed_by: 'a@example.invalid', field: 'daily_message_limit', old_value: '100', new_value: '200' },
      { changed_by: 'a@example.invalid', field: 'monthly_budget_sar', old_value: null, new_value: '60' },
      { changed_by: 'a@example.invalid', field: 'tool_add_item', old_value: 'true', new_value: 'false' },
    ]);
    expect(res.body).toMatchObject({ toolAddItem: true, voiceMaxSeconds: 120, budgetAction: 'alert', usdToSar: 3.75 }); // as the fake reads it back
  });

  it('the main provider changed: it leaves the kept fallback order, so it is never tried twice', async () => {
    results.assistant_settings = { data: { ...SAVED, fallback_order: ['openai', 'groq'] }, error: null };
    results['assistant_provider_credentials:list'] = { data: ['gemini', 'openai', 'groq'].map((p) => ({ provider_key: p, is_configured: true, last_test_status: 'success' })), error: null };
    await run(route('put', '/api/super-admin/assistant-settings'), as('super_admin', { body: { ...BODY, activeProvider: 'openai', activeModel: 'gpt-x' } }));
    expect(calls.find((c) => c[0] === 'assistant_settings' && c[1] === 'update')[2].fallback_order).toEqual(['groq']);
  });

  it('a new key: logged as changed, with nothing of the key', async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    await run(route('post', '/api/super-admin/assistant-settings/providers/:providerKey/test'),
      as('super_admin', { params: { providerKey: 'gemini' }, body: { apiKey: 'AIza-secret-key-123' } }));
    const logged = calls.find((c) => c[0] === 'assistant_settings_changes' && c[1] === 'insert')[2];
    expect(logged).toEqual([{ changed_by: 'a@example.invalid', field: 'api_key:gemini', old_value: null, new_value: null }]);
    expect(JSON.stringify(calls.filter((c) => c[0] === 'assistant_settings_changes'))).not.toContain('secret');
  });
});

describe('the reads', () => {
  it('the budget: the month in riyals and its level', async () => {
    rpc.mockResolvedValue({ data: { month: '2026-12-01', cost_usd: 13, unpriced_calls: 2 }, error: null });
    results.assistant_settings = { data: { monthly_budget_sar: 60, budget_action: 'stop', usd_to_sar: 3.75 }, error: null };
    const res = await run(route('get', '/api/super-admin/assistant-budget'), as('super_admin'));
    expect(res.body).toEqual({ month: '2026-12-01', costSar: 48.75, budgetSar: 60, action: 'stop', level: 80, unpricedCalls: 2 });
  });

  it('who is asked again: a known provider only', async () => {
    rpc.mockResolvedValue({ data: 5, error: null });
    expect((await run(route('get', '/api/super-admin/assistant-reconsent'), as('super_admin', { query: { provider: 'openai' } }))).body).toEqual({ count: 5 });
    expect(rpc).toHaveBeenCalledWith('assistant_reconsent_count', { p_provider: 'openai' });
    expect((await run(route('get', '/api/super-admin/assistant-reconsent'), as('super_admin', { query: { provider: "x'; drop" } }))).code).toBe(400);
  });
});
