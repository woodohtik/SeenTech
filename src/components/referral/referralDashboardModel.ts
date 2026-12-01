/**
 * The rules behind the referral page, the same for a shop and a partner
 * (seen-referral-program-fix-unify-task.md, phase 3).
 */
export type ReferralState = 'credited' | 'pending' | 'expired' | 'rejected';

export interface ReferralLike { status: string; qualified_until: string | null }

/** Question 3: «1000 أو أكثر» -- the minimum itself may be withdrawn (the database agrees). */
export function canWithdraw(balance: number, min: number): boolean {
  return balance > 0 && balance >= min;
}

/** How far the balance is towards the minimum, 0-100. */
export function withdrawProgress(balance: number, min: number): number {
  if (min <= 0) return 100;
  return Math.max(0, Math.min(100, Math.round((balance / min) * 100)));
}

/** A pending referral whose 30 days have passed reads as expired before the database marks it. */
export function referralStatus(r: ReferralLike, now: Date = new Date()): ReferralState {
  if (r.status === 'credited') return 'credited';
  if (r.status === 'rejected') return 'rejected';
  if (r.status === 'expired') return 'expired';
  if (r.qualified_until && new Date(r.qualified_until).getTime() < now.getTime()) return 'expired';
  return 'pending';
}

export function summarizeReferrals(refs: readonly ReferralLike[], now: Date = new Date()): { subscribed: number; waiting: number } {
  let subscribed = 0;
  let waiting = 0;
  for (const r of refs) {
    const s = referralStatus(r, now);
    if (s === 'credited') subscribed += 1;
    else if (s === 'pending') waiting += 1;
  }
  return { subscribed, waiting };
}

/** An IBAN as typed or pasted: no spaces, upper case. */
export function normalizeIban(raw: string): string {
  return raw.replace(/\s+/g, '').toUpperCase();
}

export type WithdrawalError = 'invalid_iban' | 'enter_beneficiary_name' | 'amount_range';

export function validateWithdrawal(input: { iban: string; name: string; amount: number; balance: number; min: number }): WithdrawalError | null {
  if (!/^SA\d{22}$/.test(normalizeIban(input.iban))) return 'invalid_iban';
  if (!input.name.trim()) return 'enter_beneficiary_name';
  if (!(input.amount >= input.min) || input.amount > input.balance) return 'amount_range';
  return null;
}
