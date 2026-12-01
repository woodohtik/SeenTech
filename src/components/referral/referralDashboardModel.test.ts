import { describe, expect, it } from 'vitest';
import {
  canWithdraw, withdrawProgress, referralStatus, normalizeIban, validateWithdrawal, summarizeReferrals,
} from './referralDashboardModel';

// seen-referral-program-fix-unify-task.md, phase 3: one set of rules for the
// shop's and the partner's page.
describe('withdrawing', () => {
  it('question 3: the minimum itself may be withdrawn', () => {
    expect(canWithdraw(1000, 1000)).toBe(true);
    expect(canWithdraw(999.99, 1000)).toBe(false);
    expect(canWithdraw(0, 0)).toBe(false);
  });
  it('the bar fills to the minimum and stops', () => {
    expect(withdrawProgress(250, 1000)).toBe(25);
    expect(withdrawProgress(5000, 1000)).toBe(100);
    expect(withdrawProgress(10, 0)).toBe(100);
  });
  it('an IBAN pasted with spaces, any case', () => {
    expect(normalizeIban(' sa03 8000 0000 6080 1016 7519 ')).toBe('SA0380000000608010167519');
  });
  it('the request is checked: IBAN, name, amount between the minimum and the balance', () => {
    const base = { iban: 'SA0380000000608010167519', name: 'فلان', amount: 1000, balance: 1200, min: 1000 };
    expect(validateWithdrawal(base)).toBeNull();
    expect(validateWithdrawal({ ...base, iban: 'SA123' })).toBe('invalid_iban');
    expect(validateWithdrawal({ ...base, name: '  ' })).toBe('enter_beneficiary_name');
    expect(validateWithdrawal({ ...base, amount: 999 })).toBe('amount_range');
    expect(validateWithdrawal({ ...base, amount: 1300 })).toBe('amount_range');
  });
});

describe('referrals', () => {
  const now = new Date('2026-12-01T12:00:00Z');
  it('each referral\'s state, a pending one past its 30 days read as expired', () => {
    expect(referralStatus({ status: 'credited', qualified_until: null }, now)).toBe('credited');
    expect(referralStatus({ status: 'pending', qualified_until: '2026-12-20T00:00:00Z' }, now)).toBe('pending');
    expect(referralStatus({ status: 'pending', qualified_until: '2026-11-20T00:00:00Z' }, now)).toBe('expired');
    expect(referralStatus({ status: 'rejected', qualified_until: null }, now)).toBe('rejected');
  });
  it('the summary: subscribed and waiting', () => {
    expect(summarizeReferrals([
      { status: 'credited', qualified_until: null }, { status: 'pending', qualified_until: '2026-12-20T00:00:00Z' },
      { status: 'pending', qualified_until: '2026-11-20T00:00:00Z' }, { status: 'credited', qualified_until: null },
    ], now)).toEqual({ subscribed: 2, waiting: 1 });
  });
});
