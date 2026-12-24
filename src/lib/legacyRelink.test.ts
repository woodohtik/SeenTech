import { beforeEach, describe, expect, it, vi } from 'vitest';

// seen-legacy-account-relink-task.md, phases 2 and 3: the old sign-in system's rows are linked to the
// account signed in now (link_legacy_identity), and the two account problems that are not a new customer.

const rpc = vi.fn();
const upsert = vi.fn();
vi.mock('./supabase/client', () => ({
  supabase: { rpc: (...a: unknown[]) => rpc(...a), from: () => ({ upsert: (...a: unknown[]) => upsert(...a) }) },
}));
const logError = vi.fn();
vi.mock('./logger', () => ({ logError: (...a: unknown[]) => logError(...a) }));

import { linkLegacyIdentity, relinkIfLegacy, requestIssue, resetRelinkForTests, upsertUserRow } from './legacyRelink';
import { AuthKindError } from '../utils/authErrorUtils';

const OK = { status: 'ok', users_row: 'existed', staff: 1, tenants: 0, requests: 0, legacy_admin: false };
const empty: { [k: string]: unknown; staff: unknown; saas_user: unknown; tailor_request: unknown } = { user: null, staff: null, tenant: null, saas_user: null, tailor_request: null, referral_partner: null, role_key: null, has_staff_with_pin: false };

beforeEach(() => { rpc.mockReset(); upsert.mockReset(); logError.mockReset(); resetRelinkForTests(); });

describe('linkLegacyIdentity', () => {
  it('calls the function and gives its answer', async () => {
    rpc.mockResolvedValue({ data: OK, error: null });
    expect(await linkLegacyIdentity()).toEqual(OK);
    expect(rpc).toHaveBeenCalledWith('link_legacy_identity');
  });
  it('a failure is logged, and sign-in goes on', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'down' } });
    expect(await linkLegacyIdentity()).toBeNull();
    rpc.mockRejectedValue(new Error('offline'));
    expect(await linkLegacyIdentity()).toBeNull();
    expect(logError).toHaveBeenCalled();
  });
});

describe('relinkIfLegacy (AuthContext: someone already signed in)', () => {
  it('no row on this account: links once, then reads the identity again', async () => {
    rpc.mockResolvedValue({ data: OK, error: null });
    const linked = { ...empty, staff: { id: 's1', status: 'active' } };
    const refetch = vi.fn(async () => linked);
    expect(await relinkIfLegacy('u1', empty, refetch)).toEqual({ identity: linked, legacyAdmin: false });
    expect(refetch).toHaveBeenCalledTimes(1);
    // Once a session: a second pass reads nothing more.
    expect(await relinkIfLegacy('u1', empty, refetch)).toEqual({ identity: empty, legacyAdmin: false });
    expect(rpc).toHaveBeenCalledTimes(1);
  });
  it('a row on this account already: nothing to link', async () => {
    const withStaff = { ...empty, staff: { id: 's1' } };
    const refetch = vi.fn();
    expect(await relinkIfLegacy('u2', withStaff, refetch)).toEqual({ identity: withStaff, legacyAdmin: false });
    expect(rpc).not.toHaveBeenCalled();
    expect(refetch).not.toHaveBeenCalled();
  });
  it('an old platform admin: said so, nothing read again', async () => {
    rpc.mockResolvedValue({ data: { ...OK, staff: 0, legacy_admin: true }, error: null });
    const refetch = vi.fn();
    expect(await relinkIfLegacy('u3', empty, refetch)).toEqual({ identity: empty, legacyAdmin: true });
    expect(refetch).not.toHaveBeenCalled();
  });
});

describe('requestIssue', () => {
  it('an approved request with its setup done (step 4) and no shop: not a new customer', () => {
    expect(requestIssue({ status: 'approved', onboarding_step: 4 })).toBe('setup_done_no_shop');
    expect(requestIssue({ status: 'approved', onboarding_step: 5 })).toBe('setup_done_no_shop');
  });
  it('a request still in its setup, or not approved: none', () => {
    expect(requestIssue({ status: 'approved', onboarding_step: 3 })).toBeNull();
    expect(requestIssue({ status: 'pending', onboarding_step: 4 })).toBeNull();
    expect(requestIssue(null)).toBeNull();
  });
});

describe('upsertUserRow (Login: the users row)', () => {
  const user = { id: 'u1', email: 'a@b.test', phone: '' };
  it('fine: one write', async () => {
    upsert.mockResolvedValue({ error: null });
    await upsertUserRow(user, 'سالم');
    expect(upsert).toHaveBeenCalledWith({ id: 'u1', email: 'a@b.test', display_name: 'سالم', phone: '' });
    expect(rpc).not.toHaveBeenCalled();
  });
  it('«the email exists» (23505): links the old row, then writes once more', async () => {
    upsert.mockResolvedValueOnce({ error: { code: '23505', message: 'duplicate key value violates unique constraint "users_email_key"' } }).mockResolvedValueOnce({ error: null });
    rpc.mockResolvedValue({ data: OK, error: null });
    await upsertUserRow(user, '');
    expect(rpc).toHaveBeenCalledWith('link_legacy_identity');
    expect(upsert).toHaveBeenCalledTimes(2);
    expect(upsert.mock.calls[0][0].display_name).toBe('Owner');
  });
  it('still «the email exists» after that: the friendly setup error, the detail only in the log', async () => {
    upsert.mockResolvedValue({ error: { code: '23505', message: 'duplicate key' } });
    rpc.mockResolvedValue({ data: { status: 'email_conflict' }, error: null });
    await expect(upsertUserRow(user, '')).rejects.toEqual(new AuthKindError('account_setup'));
    expect(upsert).toHaveBeenCalledTimes(2);
    expect(logError).toHaveBeenCalled();
  });
  it('refused by row security: the friendly setup error, as before', async () => {
    upsert.mockResolvedValue({ error: { code: '42501', message: 'new row violates row-level security policy' } });
    await expect(upsertUserRow(user, '')).rejects.toEqual(new AuthKindError('account_setup'));
  });
  it('another failure: logged, and sign-in goes on (as before)', async () => {
    upsert.mockResolvedValue({ error: { code: '08006', message: 'connection lost' } });
    await expect(upsertUserRow(user, '')).resolves.toBeUndefined();
    expect(logError).toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe('one call at a time', () => {
  it('Login and AuthContext asking together: one call to the database', async () => {
    let done!: (v: unknown) => void;
    rpc.mockReturnValue(new Promise((r) => { done = r; }));
    const a = linkLegacyIdentity();
    const b = linkLegacyIdentity();
    done({ data: OK, error: null });
    expect(await a).toEqual(OK);
    expect(await b).toEqual(OK);
    expect(rpc).toHaveBeenCalledTimes(1);
  });
});
