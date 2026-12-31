import { describe, expect, it } from 'vitest';
import { dismissKey, expiryNotice, onSubscriptionPage } from './SubscriptionExpiryBanner';

// seen-readiness-fixes-task.md P5 (PLATFORM-02).
const now = new Date('2026-11-23T12:00:00Z');
const at = (days: number) => new Date(now.getTime() + days * 86_400_000).toISOString();

it('is not over the subscription page, whose card says the same (seen-subscription-page-redesign-task.md)', () => {
  expect(onSubscriptionPage('/settings', '?tab=billing')).toBe(true);
  expect(onSubscriptionPage('/settings', '?tab=billing&pay=1')).toBe(true);
  expect(onSubscriptionPage('/settings', '?tab=staff')).toBe(false);
  expect(onSubscriptionPage('/orders', '')).toBe(false);
});

describe('expiryNotice', () => {
  it('a paid subscription: warns from 30 days, counting up the last part-day', () => {
    expect(expiryNotice({ subscription_status: 'active', is_trial: false, subscription_end_date: at(31) }, now)).toBeNull();
    expect(expiryNotice({ subscription_status: 'active', is_trial: false, subscription_end_date: at(30) }, now)).toEqual({ kind: 'subscription', days: 30 });
    expect(expiryNotice({ subscription_status: 'active', is_trial: false, subscription_end_date: at(0.5) }, now)).toEqual({ kind: 'subscription', days: 1 });
  });

  it('after the end: the grace notice with the lock date, 3 days on, then nothing', () => {
    const n = expiryNotice({ subscription_status: 'active', is_trial: false, subscription_end_date: at(-1) }, now);
    expect(n).toEqual({ kind: 'grace', lockAt: new Date(at(2)) });
    expect(expiryNotice({ subscription_status: 'active', is_trial: false, subscription_end_date: at(-3.5) }, now)).toBeNull();
  });

  it('a trial: from 7 days only; a locked shop: nothing', () => {
    expect(expiryNotice({ subscription_status: 'trial', is_trial: true, trial_ends_at: at(10) }, now)).toBeNull();
    expect(expiryNotice({ subscription_status: 'trial', is_trial: true, trial_ends_at: at(6.2) }, now)).toEqual({ kind: 'trial', days: 7 });
    expect(expiryNotice({ subscription_status: 'locked', subscription_end_date: at(-1) }, now)).toBeNull();
  });
});

// seen-moyasar-payments-task.md, phase 6.
describe('dismissKey', () => {
  const key = (days: number, end = 'e1') => dismissKey({ kind: 'subscription', days }, 't', end);
  it('dismissed once per stage: from 30 days, then again from 7', () => {
    expect(key(29)).toBe(key(8));
    expect(key(7)).toBe(key(2));
    expect(key(8)).not.toBe(key(7));
    expect(key(20, 'e2')).not.toBe(key(20)); // next year's notice shows again
  });
  it('the last day, the grace days and a trial stay', () => {
    expect(key(1)).toBeNull();
    expect(dismissKey({ kind: 'grace', lockAt: now }, 't', 'e')).toBeNull();
    expect(dismissKey({ kind: 'trial', days: 5 }, 't', 'e')).toBeNull();
  });
});
