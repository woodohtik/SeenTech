import { describe, expect, it, vi } from 'vitest';
import { respondPublicDesign, viewPublicDesign } from './publicDesign';

// seen-open-verticals-task.md, wave 3 (item 5): the design approval link, as the server serves it.
describe('viewPublicDesign', () => {
  it("the design's photos as signed links, never their storage paths", async () => {
    const rpc = vi.fn(async () => ({ data: { order: { number: 4 }, images: ['t/o/logo.webp'], status: 'pending' }, error: null }));
    const sign = vi.fn(async () => ({ 't/o/logo.webp': 'https://signed/logo' }));
    const r = await viewPublicDesign(rpc, sign, 'tok');
    expect(r).toEqual({ status: 200, body: { order: { number: 4 }, images: ['https://signed/logo'], status: 'pending' } });
    expect(sign).toHaveBeenCalledWith(['t/o/logo.webp']);
  });
  it('no link: 404', async () => {
    expect((await viewPublicDesign(vi.fn(async () => ({ data: null, error: null })), vi.fn(), 'tok')).status).toBe(404);
  });
});

describe('respondPublicDesign', () => {
  it('approve or ask for a change only; the name trimmed', async () => {
    const rpc = vi.fn(async () => ({ data: { status: 'approved' }, error: null }));
    expect((await respondPublicDesign(rpc, 'tok', { action: 'approve', name: ' سارة ' })).status).toBe(200);
    expect(rpc).toHaveBeenCalledWith('design_public_respond', { p_token: 'tok', p_action: 'approve', p_name: 'سارة', p_note: null });
    expect((await respondPublicDesign(vi.fn(), 'tok', { action: 'reject', name: 'سارة' })).status).toBe(400);
  });
  it("the database's refusal as its sentence, with its code", async () => {
    const rpc = vi.fn(async () => ({ data: null, error: { code: '22023', message: 'تم اعتماد التصميم من قبل' } }));
    expect(await respondPublicDesign(rpc, 'tok', { action: 'approve', name: 'سارة' })).toEqual({ status: 400, body: { error: 'تم اعتماد التصميم من قبل', code: '22023' } });
  });
});
