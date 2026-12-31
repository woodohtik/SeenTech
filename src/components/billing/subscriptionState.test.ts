import { describe, expect, it } from 'vitest';
import { endAfterPaying, payablePlans, soldOnline, subscriptionState, termProgress } from './subscriptionState';

// seen-subscription-page-redesign-task.md: one state at a time, the most pressing first.
const now = new Date('2026-12-31T00:00:00Z');
const at = (days: number) => new Date(now.getTime() + days * 86_400_000).toISOString();
const paid = { plan_id: 'basic', status: 'active', subscription_status: 'active', subscription_end_date: at(100) };
const kind = (over = {}, transferPending = false, lastOnline: { status: string; expires_at: string } | null = null) =>
  subscriptionState({ ...paid, ...over }, { transferPending, lastOnline, now });
const failed = { status: 'failed', expires_at: at(1) };

describe('subscriptionState', () => {
  it('by the end of the term', () => {
    expect(kind().kind).toBe('active');
    expect(kind({ subscription_end_date: at(31) }).kind).toBe('active');
    expect(kind({ subscription_end_date: at(30) })).toEqual({ kind: 'ending', days: 30 });
    expect(kind({ subscription_end_date: at(-1) })).toEqual({ kind: 'grace', lockAt: new Date(at(2)) });
    expect(kind({ subscription_end_date: at(-4) })).toEqual({ kind: 'grace', lockAt: null });
    expect(kind({ subscription_end_date: null }).kind).toBe('active');
  });
  it('money already sent comes first, then the lock, then a failed payment', () => {
    const locked = { subscription_status: 'locked', subscription_end_date: at(-10) };
    expect(kind(locked, true, failed).kind).toBe('review');
    expect(kind(locked, false, failed).kind).toBe('locked');
    expect(kind({ subscription_end_date: at(5) }, false, failed).kind).toBe('failed');
    expect(kind({}, false, { status: 'paid', expires_at: at(1) }).kind).toBe('active');
  });
  it('a trial, a trial that ended, and a shop the platform stopped', () => {
    const trial = { plan_id: 'free', subscription_status: 'trial', subscription_end_date: null, created_at: at(-8), trial_ends_at: at(6) };
    expect(kind(trial)).toMatchObject({ kind: 'trial', days: 6 });
    expect(kind({ ...trial, trial_ends_at: at(-1) }).kind).toBe('locked');
    expect(kind({ status: 'suspended' }).kind).toBe('suspended');
  });
});

it('the bar: from the receipt that covers today, else one term before the end; nothing without an end', () => {
  const receipt = { period_start: at(-200), period_end: at(165) } as never;
  expect(termProgress(at(165), 'year', [receipt], now)).toMatchObject({ days: 165, passed: 200, percent: 55 });
  // Renewed early: the year paid for has not begun, and the bar runs to its end.
  expect(termProgress(at(530), 'year', [{ period_start: at(165), period_end: at(530) } as never, receipt], now)).toMatchObject({ days: 530, passed: 200 });
  expect(termProgress(at(10), 'month', [], now)).toMatchObject({ days: 10, passed: 21 });
  expect(termProgress(null, 'year', [], now)).toBeNull();
  expect(termProgress(at(-1), 'year', [], now)).toBeNull();
});

it('what can be paid for, and what online', () => {
  const plans = [{ id: 'free', name: 'f', price: 0, billing_period: 'year' }, { id: 'month', name: 'm', price: 99, billing_period: 'month' }, { id: 'pro', name: 'p', price: 1999, billing_period: 'year' }, { id: 'basic', name: 'b', price: 999, billing_period: 'year' }];
  expect(payablePlans(plans, 'free').map((p) => p.id)).toEqual(['basic', 'pro', 'month']);
  expect(payablePlans(plans, 'pro').map((p) => p.id)).toEqual(['pro', 'basic', 'month']);
  expect(plans.filter((p) => soldOnline(p, {})).map((p) => p.id)).toEqual(['pro', 'basic']);
  expect(soldOnline(plans[3], { license_type: 'lifetime' })).toBe(false);
});

it('a term from the later of today and the current end', () => {
  expect(endAfterPaying('2027-02-01T00:00:00Z', 'year', now).toISOString().slice(0, 10)).toBe('2028-02-01');
  expect(endAfterPaying('2026-01-01T00:00:00Z', 'year', now).toISOString().slice(0, 10)).toBe('2027-12-31');
  expect(endAfterPaying(null, 'year', now).toISOString().slice(0, 10)).toBe('2027-12-31');
  expect(endAfterPaying('2027-02-01T00:00:00Z', 'month', now).toISOString().slice(0, 10)).toBe('2027-03-01');
});
