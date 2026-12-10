import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.fn();
vi.mock('./supabase/client', () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...a) } }));

import { fetchSessionIdentity } from './sessionIdentity';

const answer = { user: { id: 'u1' }, staff: null, tenant: null, saas_user: { role: 'super_admin', is_active: true }, has_staff_with_pin: false };

beforeEach(() => { rpc.mockReset(); });

describe('the identity of the signed-in account: one request at a time', () => {
  it('two auth events at once share one get_session_identity (seen-superadmin-audit-2026-12-10-task.md, phase 4)', async () => {
    let release!: (v: unknown) => void;
    rpc.mockReturnValueOnce(new Promise((r) => { release = r; }));
    const a = fetchSessionIdentity('u1');
    const b = fetchSessionIdentity('u1');
    release({ data: answer, error: null });
    const [x, y] = await Promise.all([a, b]);
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(x.saas_user?.role).toBe('super_admin');
    expect(y).toEqual(x);
  });

  it('once answered, the next call asks again (a role may have changed)', async () => {
    rpc.mockResolvedValue({ data: answer, error: null });
    await fetchSessionIdentity('u1');
    await fetchSessionIdentity('u1');
    expect(rpc).toHaveBeenCalledTimes(2);
  });

  it('a failed request is not kept: the next call tries again', async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: '500', message: 'boom' } }).mockResolvedValueOnce({ data: answer, error: null });
    await expect(fetchSessionIdentity('u1')).rejects.toBeTruthy();
    await expect(fetchSessionIdentity('u1')).resolves.toMatchObject({ user: { id: 'u1' } });
  });
});
