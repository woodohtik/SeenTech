/**
 * The old sign-in system's rows, linked to the account signed in now (seen-legacy-account-relink-task.md).
 *
 * People who used Seen before the move to Supabase sign in with the same email and get a new uid; their
 * staff row, their shop and their sign-up request still carry the old 28-character one, so the app
 * found nothing and sent them to sign-up. `link_legacy_identity()` (database) moves those rows to the
 * new account by its confirmed email -- never a row of a live account, never a platform admin's.
 */
import { supabase } from './supabase/client';
import { logError } from './logger';
import { AuthKindError } from '../utils/authErrorUtils';

export interface LegacyLinkResult {
  status: 'ok' | 'skipped' | 'email_conflict';
  users_row?: 'existed' | 'created';
  staff?: number;
  tenants?: number;
  requests?: number;
  legacy_admin?: boolean;
}

/** Login and AuthContext may ask at the same moment: one call to the database. */
let inflight: Promise<LegacyLinkResult | null> | null = null;

/** Calls link_legacy_identity(). A failure is logged and gives null: sign-in goes on without it. */
export function linkLegacyIdentity(): Promise<LegacyLinkResult | null> {
  if (!inflight) inflight = callLink().finally(() => { inflight = null; });
  return inflight;
}

async function callLink(): Promise<LegacyLinkResult | null> {
  try {
    const { data, error } = await supabase.rpc('link_legacy_identity' as any);
    if (error) {
      logError(error, { where: 'link_legacy_identity' });
      return null;
    }
    return (data as LegacyLinkResult) ?? null;
  } catch (e) {
    logError(e, { where: 'link_legacy_identity' });
    return null;
  }
}

/** Something was moved to the new account: the identity must be read again. */
export function linkedSomething(r: LegacyLinkResult | null): boolean {
  return !!r && r.status === 'ok' && ((r.staff ?? 0) + (r.tenants ?? 0) + (r.requests ?? 0) > 0 || r.users_row === 'created');
}

type IdentityLike = { staff: unknown; tenant?: unknown; saas_user: unknown; tailor_request: unknown; referral_partner?: unknown };

/** Accounts already linked this session (AuthContext asks once a session, not on every pass). */
const tried = new Set<string>();
export function resetRelinkForTests(): void { tried.clear(); }

/**
 * AuthContext: an account with no row of its own (no staff, admin, request or partner row) may be an
 * old one. Links once a session; when something moved, reads the identity again.
 */
export async function relinkIfLegacy<T extends IdentityLike>(
  uid: string,
  identity: T,
  refetch: () => Promise<T>,
): Promise<{ identity: T; legacyAdmin: boolean }> {
  const hasRow = identity.staff || identity.saas_user || identity.tailor_request || identity.referral_partner;
  if (hasRow || tried.has(uid)) return { identity, legacyAdmin: false };
  tried.add(uid);
  const r = await linkLegacyIdentity();
  const legacyAdmin = r?.legacy_admin === true;
  if (!linkedSomething(r) || (legacyAdmin && !(r!.staff || r!.tenants || r!.requests))) return { identity, legacyAdmin };
  return { identity: await refetch(), legacyAdmin };
}

export type RequestIssue = 'setup_done_no_shop' | null;

/**
 * An approved sign-up whose setup is done (step 4 or more) and no shop found is not a new customer:
 * the shop was lost on the way (the founder's question 6). Shown «تواصل مع إدارة سين», not sign-up.
 */
export function requestIssue(request: { status?: string | null; onboarding_step?: number | null } | null | undefined): RequestIssue {
  if (!request || request.status !== 'approved') return null;
  return (request.onboarding_step ?? 0) >= 4 ? 'setup_done_no_shop' : null;
}

/**
 * Login: the users row of the account signed in now. «The email exists» (23505) means an old row has it:
 * link the old rows, then write once more; still refused, the friendly setup error (detail in the log).
 */
export async function upsertUserRow(user: { id: string; email?: string | null; phone?: string | null }, displayName: string): Promise<void> {
  const row = { id: user.id, email: user.email, display_name: displayName || 'Owner', phone: user.phone || '' };
  let { error } = await supabase.from('users').upsert(row as any);
  if (error?.code === '23505') {
    await linkLegacyIdentity();
    ({ error } = await supabase.from('users').upsert(row as any));
  }
  if (!error) return;
  logError(error, { where: 'users.upsert', uid: user.id });
  // Refused by row security, or the email still taken: the account cannot be set up from here.
  // Anything else went on as before (the identity read below decides).
  if (error.code === '23505' || error.code === '42501' || error.message?.includes('row-level security')) {
    throw new AuthKindError('account_setup');
  }
}
