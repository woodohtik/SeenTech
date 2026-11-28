/**
 * The customer's quote link (seen-open-verticals-task.md, shared item 3), as
 * the server serves it: GET /api/public/quote/:token and POST .../respond.
 * The database functions (quote_public_view / quote_public_respond) are the
 * service role's only; this checks the answer's shape before it gets there.
 */
type Rpc = (fn: string, args: Record<string, unknown>) => Promise<{ data: any; error: { code?: string; message?: string } | null }>;
type Reply = { status: number; body: unknown };

const ACTIONS = new Set(['approve', 'request_change', 'reject']);

export async function viewPublicQuote(rpc: Rpc, token: string): Promise<Reply> {
  const { data, error } = await rpc('quote_public_view', { p_token: token });
  if (error) return { status: 500, body: { error: 'تعذّر فتح العرض' } };
  if (!data) return { status: 404, body: { error: 'Quote not found' } };
  return { status: 200, body: data };
}

export async function respondPublicQuote(rpc: Rpc, token: string, body: any): Promise<Reply> {
  const action = String(body?.action || '');
  const name = String(body?.name ?? '').trim();
  const note = String(body?.note ?? '').trim();
  const option = body?.option == null ? null : String(body.option);
  if (!ACTIONS.has(action) || name.length > 120 || note.length > 1000 || (option !== null && option.length > 20)) {
    return { status: 400, body: { error: 'طلب غير صالح' } };
  }
  const { data, error } = await rpc('quote_public_respond', {
    p_token: token, p_action: action, p_option: option, p_name: name, p_note: note || null,
  });
  if (error) {
    if (error.code === 'P0002') return { status: 404, body: { error: 'Quote not found' } };
    if (error.code === '22023') return { status: 400, body: { error: error.message || 'طلب غير صالح', code: '22023' } };
    return { status: 500, body: { error: 'تعذّر حفظ الرد' } };
  }
  return { status: 200, body: data };
}
