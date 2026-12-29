import { describe, it, expect, vi, beforeEach } from 'vitest';

// seen-assistant-admin-task.md, phase 4: the «ما رد عليها» routes and the taught answers. Who may use them is in
// assistantAnalytics.test.ts (every route of the centre: 403 for a shop's owner, support and sales).
const rpc = vi.fn(async (..._a: any[]) => ({ data: null as any, error: null as any }));
const calls: any[] = [];
let read: any = { data: null, error: null };
function chain(table: string) {
  const q: any = {};
  for (const m of ['select', 'eq', 'order', 'update', 'delete', 'insert']) q[m] = (...a: any[]) => { calls.push([table, m, ...a]); return q; };
  q.maybeSingle = async () => read;
  q.then = (ok: any, bad: any) => Promise.resolve({ data: [], error: null }).then(ok, bad);
  return q;
}
vi.mock('../supabase-admin.ts', () => ({ supabaseAdmin: { from: (t: string) => chain(t), rpc: (...a: any[]) => rpc(...a) } }));
vi.mock('../logger.ts', () => ({ logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn() } }));
const clear = vi.fn();
vi.mock('../assistantTurn.ts', () => ({ clearAssistantTurnCache: () => clear() }));

const { parseAnswer, registerAssistantUnansweredRoutes } = await import('./assistantUnanswered');

function route(method: string, path: string) {
  const list: any[] = [];
  const app: any = {};
  for (const m of ['get', 'post', 'put', 'patch', 'delete']) app[m] = (p: string, ...c: any[]) => list.push({ m, p, c });
  registerAssistantUnansweredRoutes(app);
  return list.find((r) => r.m === method && r.p === path)!.c.slice(1);
}
async function run(handlers: any[], req: any) {
  const res: any = { code: 200, body: undefined, status(c: number) { this.code = c; return this; }, json(b: any) { this.body = b; return this; } };
  for (const h of handlers) {
    let next = false;
    await h({ params: {}, query: {}, body: {}, ...req, user: { uid: 'u', email: 'a@example.invalid', role: 'super_admin' } }, res, () => { next = true; });
    if (!next) break;
  }
  return res;
}
const ID = 'a4100000-0000-4000-8000-0000000000aa';
beforeEach(() => { rpc.mockReset(); rpc.mockResolvedValue({ data: null, error: null }); calls.length = 0; clear.mockClear(); read = { data: null, error: null }; });

describe('a taught answer', () => {
  it('a question up to 200 letters and an answer up to 500', () => {
    expect(parseAnswer({ question: ' كيف؟ ', answer: ' كذا. ' })).toEqual({ question: 'كيف؟', answer: 'كذا.' });
    expect(parseAnswer({ question: 'q', answer: 'x'.repeat(501) })).toEqual({ error: 'الجواب من حرف إلى 500 حرف' });
    expect(parseAnswer({ question: '', answer: 'a' })).toHaveProperty('error');
  });

  it('saved: its topic marked solved by the database, and every shop\'s Salem has it at once', async () => {
    rpc.mockResolvedValue({ data: 'new-id', error: null });
    const res = await run(route('post', '/api/super-admin/assistant-answers'), { body: { topicId: ID, question: 'كيف أعدل الفاتورة؟', answer: 'من المبيعات.' } });
    expect(res.body).toEqual({ id: 'new-id' });
    expect(rpc).toHaveBeenCalledWith('assistant_save_answer', { p_topic: ID, p_question: 'كيف أعدل الفاتورة؟', p_answer: 'من المبيعات.', p_by: 'a@example.invalid' });
    expect(clear).toHaveBeenCalledTimes(1);
  });

  it('the 51st: 409 with words, nothing cleared', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'assistant_answers_full' } });
    const res = await run(route('post', '/api/super-admin/assistant-answers'), { body: { question: 'q', answer: 'a' } });
    expect(res.code).toBe(409);
    expect(res.body.message).toMatch(/50/);
    expect(clear).not.toHaveBeenCalled();
  });

  it('edited or deleted: Salem has the change at once', async () => {
    await run(route('put', '/api/super-admin/assistant-answers/:id'), { params: { id: ID }, body: { question: 'q', answer: 'a' } });
    await run(route('delete', '/api/super-admin/assistant-answers/:id'), { params: { id: ID } });
    expect(clear).toHaveBeenCalledTimes(2);
    expect((await run(route('delete', '/api/super-admin/assistant-answers/:id'), { params: { id: "1' or 1=1" } })).code).toBe(400);
  });
});

describe('the list', () => {
  it('a status from the four only', async () => {
    expect((await run(route('patch', '/api/super-admin/assistant-unanswered/:id'), { params: { id: ID }, body: { status: 'solved' } })).code).toBe(200);
    expect(calls.find((c) => c[1] === 'update')[2]).toMatchObject({ status: 'solved' });
    expect((await run(route('patch', '/api/super-admin/assistant-unanswered/:id'), { params: { id: ID }, body: { status: 'deleted' } })).code).toBe(400);
  });

  it('merging needs two different topics', async () => {
    expect((await run(route('post', '/api/super-admin/assistant-unanswered/merge'), { body: { from: ID, into: ID } })).code).toBe(400);
    await run(route('post', '/api/super-admin/assistant-unanswered/merge'), { body: { from: ID, into: 'a4100000-0000-4000-8000-0000000000bb' } });
    expect(rpc).toHaveBeenCalledWith('assistant_merge_topics', { p_from: ID, p_into: 'a4100000-0000-4000-8000-0000000000bb' });
  });

  it('a «not helpful» rating moved: its question recorded as from a rating; one with no question: 404', async () => {
    read = { data: { tenant_id: 't1', question: 'وين التقارير؟', page: 'reports' }, error: null };
    await run(route('post', '/api/super-admin/assistant-feedback/:id/unanswered'), { params: { id: ID }, body: { reason: 'no_explain', topic: 'التقارير' } });
    expect(rpc).toHaveBeenCalledWith('assistant_record_unanswered', { p: { tenant_id: 't1', question: 'وين التقارير؟', reason: 'no_explain', topic: 'التقارير', page: 'reports', source: 'rating' } });
    read = { data: { tenant_id: 't1', question: null }, error: null };
    expect((await run(route('post', '/api/super-admin/assistant-feedback/:id/unanswered'), { params: { id: ID }, body: { reason: 'no_explain', topic: 'x' } })).code).toBe(404);
    expect((await run(route('post', '/api/super-admin/assistant-feedback/:id/unanswered'), { params: { id: ID }, body: { reason: 'daily_limit', topic: 'x' } })).code).toBe(400);
  });
});
