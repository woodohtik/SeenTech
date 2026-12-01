// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { captureReferralCode, clearPendingReferralCode, getPendingReferralCode } from './referralCode';
import { recordPendingReferral, retryPendingReferralOnce, REFERRAL_RETRY_KEY, type ReferralSignupDeps } from './referralSignup';

// seen-referral-program-fix-unify-task.md, phase 1 items 4-5: the kept code
// is cleared only once recorded; a failure stays, goes to Sentry (no personal
// data), and is tried again once per session at the owner's next sign-in.
afterEach(() => { clearPendingReferralCode(); localStorage.clear(); sessionStorage.clear(); });

const deps = (ok = { shop: true, partner: true }) => ({
  recordShop: vi.fn<ReferralSignupDeps['recordShop']>(async () => ok.shop),
  recordPartner: vi.fn<ReferralSignupDeps['recordPartner']>(async () => ok.partner),
  log: vi.fn<ReferralSignupDeps['log']>(),
});

describe('recordPendingReferral', () => {
  it('no code kept: nothing asked', async () => {
    const d = deps();
    expect(await recordPendingReferral('t1', d)).toBe('none');
    expect(d.recordShop).not.toHaveBeenCalled();
  });
  it('recorded by both programs\' functions (each ignores the other\'s code), then cleared', async () => {
    captureReferralCode('?ref=P13672C');
    const d = deps();
    expect(await recordPendingReferral('t1', d)).toBe('recorded');
    expect(d.recordShop).toHaveBeenCalledWith('P13672C', 't1');
    expect(d.recordPartner).toHaveBeenCalledWith('P13672C', 't1');
    expect(getPendingReferralCode()).toBeNull();
  });
  it('a failure keeps the code and is reported, with no personal data', async () => {
    captureReferralCode('?ref=S4D5F40');
    const d = deps({ shop: false, partner: true });
    expect(await recordPendingReferral('t1', d)).toBe('failed');
    expect(getPendingReferralCode()).toBe('S4D5F40');
    expect(d.log).toHaveBeenCalledTimes(1);
    const [, context] = d.log.mock.calls[0];
    expect(context).toEqual({ where: 'referral_record', program: 'shop' });
  });
  it('a thrown error is a failure too, never thrown on to the sign-up', async () => {
    captureReferralCode('?ref=S4D5F40');
    const d = deps();
    d.recordShop = vi.fn(async () => { throw new Error('offline'); });
    await expect(recordPendingReferral('t1', d)).resolves.toBe('failed');
    expect(getPendingReferralCode()).toBe('S4D5F40');
  });
});

describe('retryPendingReferralOnce', () => {
  it('tries once per session, and only with a kept code', async () => {
    const d = deps();
    expect(await retryPendingReferralOnce('t1', d)).toBe('none');
    captureReferralCode('?ref=S4D5F40');
    d.recordShop = vi.fn(async () => false);
    expect(await retryPendingReferralOnce('t1', d)).toBe('failed');
    expect(sessionStorage.getItem(REFERRAL_RETRY_KEY)).toBe('1');
    expect(await retryPendingReferralOnce('t1', d)).toBe('skipped');
    expect(d.recordShop).toHaveBeenCalledTimes(1);
  });
});
