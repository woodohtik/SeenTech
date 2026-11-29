/**
 * The design approval link (seen-open-verticals-task.md, wave 3, item 5), as
 * the server serves it: GET /api/public/design/:token and POST .../respond.
 * The database functions are the service role's only; the design photos sit
 * in the private order-images bucket, so the server signs their links.
 */
type Rpc = (fn: string, args: Record<string, unknown>) => Promise<{ data: any; error: { code?: string; message?: string } | null }>;
type Sign = (paths: string[]) => Promise<Record<string, string>>;
type Reply = { status: number; body: unknown };

export async function viewPublicDesign(rpc: Rpc, sign: Sign, token: string): Promise<Reply> {
  const { data, error } = await rpc('design_public_view', { p_token: token });
  if (error) return { status: 500, body: { error: 'تعذّر فتح التصميم' } };
  if (!data) return { status: 404, body: { error: 'Design not found' } };
  const paths: string[] = Array.isArray(data.images) ? data.images.filter((p: unknown) => typeof p === 'string') : [];
  const links = paths.length ? await sign(paths) : {};
  return { status: 200, body: { ...data, images: paths.map((p) => links[p]).filter(Boolean) } };
}

export async function respondPublicDesign(rpc: Rpc, token: string, body: any): Promise<Reply> {
  const action = String(body?.action || '');
  const name = String(body?.name ?? '').trim();
  const note = String(body?.note ?? '').trim();
  if (!['approve', 'request_change'].includes(action) || name.length > 120 || note.length > 1000) {
    return { status: 400, body: { error: 'طلب غير صالح' } };
  }
  const { data, error } = await rpc('design_public_respond', { p_token: token, p_action: action, p_name: name, p_note: note || null });
  if (error) {
    if (error.code === 'P0002') return { status: 404, body: { error: 'Design not found' } };
    if (error.code === '22023') return { status: 400, body: { error: error.message || 'طلب غير صالح', code: '22023' } };
    return { status: 500, body: { error: 'تعذّر حفظ الرد' } };
  }
  return { status: 200, body: data };
}
