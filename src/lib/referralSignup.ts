import { clearPendingReferralCode, getPendingReferralCode } from './referralCode';

/**
 * Recording the kept referral code for a new shop (seen-referral-program-fix-unify-task.md,
 * phase 1 items 4-5). Both programs' functions are asked: each ignores a
 * code that is not its own and a shop already referred, so asking twice --
 * or again later -- is safe. The code is cleared only once both answered;
 * a failure keeps it, goes to Sentry with no personal data (only which
 * program's code it was), and is tried once more per session at the
 * owner's next sign-in (retryPendingReferralOnce). Never throws: a sign-up
 * never waits on, or fails for, a referral.
 */
export interface ReferralSignupDeps {
  recordShop: (code: string, tenantId: string) => Promise<boolean>;
  recordPartner: (code: string, tenantId: string) => Promise<boolean>;
  log: (error: unknown, context: Record<string, string>) => void;
}

export const REFERRAL_RETRY_KEY = 'seen.referral.retried';

async function defaultDeps(): Promise<ReferralSignupDeps> {
  const [{ recordReferralOnSignup }, { recordReferralOnPartnerSignup }, { logError }] = await Promise.all([
    import('../services/referralService'), import('../services/partnerReferralService'), import('./logger'),
  ]);
  return { recordShop: recordReferralOnSignup, recordPartner: recordReferralOnPartnerSignup, log: (e, c) => { logError(e, c); } };
}

export async function recordPendingReferral(tenantId: string, given?: ReferralSignupDeps): Promise<'none' | 'recorded' | 'failed'> {
  const code = getPendingReferralCode();
  if (!code || !tenantId) return 'none';
  const program = code.startsWith('P') ? 'partner' : 'shop';
  try {
    const deps = given ?? await defaultDeps();
    const [shop, partner] = await Promise.all([deps.recordShop(code, tenantId), deps.recordPartner(code, tenantId)]);
    if (shop && partner) {
      clearPendingReferralCode();
      return 'recorded';
    }
    deps.log(new Error('referral record failed'), { where: 'referral_record', program });
    return 'failed';
  } catch (e) {
    try { (given ?? await defaultDeps()).log(e, { where: 'referral_record', program }); } catch { /* logging must not throw */ }
    return 'failed';
  }
}

/** At the owner's sign-in: one more try per session for a code still kept. */
export async function retryPendingReferralOnce(tenantId: string, given?: ReferralSignupDeps): Promise<'none' | 'skipped' | 'recorded' | 'failed'> {
  if (!getPendingReferralCode()) return 'none';
  try {
    if (sessionStorage.getItem(REFERRAL_RETRY_KEY)) return 'skipped';
    sessionStorage.setItem(REFERRAL_RETRY_KEY, '1');
  } catch { /* no session storage: try once now */ }
  return recordPendingReferral(tenantId, given);
}
