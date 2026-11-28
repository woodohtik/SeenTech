import { describe, expect, it, vi } from 'vitest';
import { respondPublicQuote, viewPublicQuote } from './publicQuotes';

// seen-open-verticals-task.md, shared item 3: the customer's quote link, as the server serves it.
describe('viewPublicQuote', () => {
  it('the quote as the database gives it', async () => {
    const rpc = vi.fn(async () => ({ data: { quote: { number: 1 } }, error: null }));
    expect(await viewPublicQuote(rpc, 'tok')).toEqual({ status: 200, body: { quote: { number: 1 } } });
    expect(rpc).toHaveBeenCalledWith('quote_public_view', { p_token: 'tok' });
  });
  it('none (or a draft): 404', async () => {
    expect((await viewPublicQuote(vi.fn(async () => ({ data: null, error: null })), 'tok')).status).toBe(404);
  });
});

describe('respondPublicQuote', () => {
  const ok = vi.fn(async () => ({ data: { status: 'approved' }, error: null }));
  it('passes the answer on, trimmed', async () => {
    const r = await respondPublicQuote(ok, 'tok', { action: 'approve', option: 'ب', name: '  محمد  ', note: '' });
    expect(r).toEqual({ status: 200, body: { status: 'approved' } });
    expect(ok).toHaveBeenCalledWith('quote_public_respond', { p_token: 'tok', p_action: 'approve', p_option: 'ب', p_name: 'محمد', p_note: null });
  });
  it('an unknown action or an overlong field never reaches the database', async () => {
    const rpc = vi.fn();
    expect((await respondPublicQuote(rpc, 'tok', { action: 'delete', name: 'x y' })).status).toBe(400);
    expect((await respondPublicQuote(rpc, 'tok', { action: 'reject', name: 'x'.repeat(121) })).status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });
  it("the database's refusal reaches the customer as its sentence", async () => {
    const rpc = vi.fn(async () => ({ data: null, error: { code: '22023', message: 'تم الرد على هذا العرض' } }));
    expect(await respondPublicQuote(rpc, 'tok', { action: 'reject', name: 'محمد' })).toEqual({ status: 400, body: { error: 'تم الرد على هذا العرض', code: '22023' } });
  });
});
