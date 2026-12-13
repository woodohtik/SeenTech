import { test, expect, describe } from 'vitest';
import { getPlanName, getSubscriptionInfo, endsWithinDays } from './tenantSubscription';
import type { Tenant, Plan } from '../types';

const plans: Plan[] = [
  { id: 'free', name: 'مجانية', price: 0, features: [], maxStaff: 1, maxOrders: 10 },
  { id: 'basic', name: 'أساسية', price: 99, features: [], maxStaff: 5, maxOrders: 1000 },
];

const NOW = new Date('2026-12-10T12:00:00Z');
const day = (n: number) => new Date(NOW.getTime() + n * 86_400_000).toISOString();

const baseTenant: Tenant = {
  id: 't1',
  name: 'محل تجريبي',
  ownerEmail: 'owner@example.com',
  phone: '0500000000',
  status: 'active',
  planId: 'basic',
  inventoryStrategy: 'centralized',
  createdAt: day(-20),
};

test('getPlanName returns the matching plan name', () => {
  expect(getPlanName(plans, 'basic', 'خطة مخصصة')).toBe('أساسية');
});

test('getPlanName falls back to the custom-plan label when no plan matches', () => {
  expect(getPlanName(plans, 'nonexistent', 'خطة مخصصة')).toBe('خطة مخصصة');
});

// seen-superadmin-audit-2026-12-10-task.md, phase 1 item 9 (M3): the state is the
// shop's real one -- subscription_status, trial_ends_at, subscription_end_date --
// not an estimate from the join date or a plan's name.
describe('getSubscriptionInfo', () => {
  test('a trial: its days from trial_ends_at, even after an extension', () => {
    const info = getSubscriptionInfo(plans, { ...baseTenant, planId: 'free', subscription_status: 'trial', is_trial: true, trial_ends_at: day(5) }, NOW);
    expect(info).toMatchObject({ state: 'trial', isTrial: true, daysLeft: 5 });
    expect(info.expiryDate?.toISOString()).toBe(day(5));
  });

  test('a trial past its end: «تجربة منتهية», days negative', () => {
    const info = getSubscriptionInfo(plans, { ...baseTenant, planId: 'free', subscription_status: 'trial', is_trial: true, trial_ends_at: day(-3) }, NOW);
    expect(info).toMatchObject({ state: 'trial_ended', isTrial: true, daysLeft: -3 });
  });

  test('a locked trial (the server locked it) is an ended trial, whatever its plan is called', () => {
    const info = getSubscriptionInfo(plans, { ...baseTenant, planId: 'basic', subscription_status: 'locked', is_trial: true, trial_ends_at: day(-40) }, NOW);
    expect(info).toMatchObject({ state: 'trial_ended', daysLeft: -40 });
  });

  test('a trial with no trial_ends_at (an old shop): 14 days from joining', () => {
    const info = getSubscriptionInfo(plans, { ...baseTenant, planId: 'free', subscription_status: 'trial', is_trial: true }, NOW);
    expect(info).toMatchObject({ state: 'trial_ended', daysLeft: -6 });
  });

  test('paid: its days to subscription_end_date', () => {
    const info = getSubscriptionInfo(plans, { ...baseTenant, subscription_status: 'active', is_trial: false, subscription_end_date: day(200) }, NOW);
    expect(info).toMatchObject({ state: 'paid', isTrial: false, daysLeft: 200 });
  });

  test('paid and past its end (still active in its grace days, or locked): «مدفوع منتهي»', () => {
    expect(getSubscriptionInfo(plans, { ...baseTenant, subscription_status: 'active', is_trial: false, subscription_end_date: day(-1) }, NOW).state).toBe('paid_ended');
    expect(getSubscriptionInfo(plans, { ...baseTenant, subscription_status: 'locked', is_trial: false, subscription_end_date: day(-9) }, NOW))
      .toMatchObject({ state: 'paid_ended', daysLeft: -9 });
  });

  test('paid with no end date: paid, no days', () => {
    expect(getSubscriptionInfo(plans, { ...baseTenant, subscription_status: 'active', is_trial: false }, NOW)).toMatchObject({ state: 'paid', daysLeft: null, expiryDate: null });
  });

  test('a shop the admin turned off is «معطّل», before anything else', () => {
    expect(getSubscriptionInfo(plans, { ...baseTenant, status: 'inactive', subscription_status: 'active', subscription_end_date: day(100) }, NOW).state).toBe('disabled');
  });

  test('progress stays between 0 and 100', () => {
    for (const end of [day(-100), day(0), day(500)]) {
      const p = getSubscriptionInfo(plans, { ...baseTenant, subscription_status: 'active', is_trial: false, subscription_end_date: end }, NOW).progress;
      expect(p).toBeGreaterThanOrEqual(0);
      expect(p).toBeLessThanOrEqual(100);
    }
  });
});

// M2: «تنتهي خلال 3 أيام» counts a running trial only -- not one that ended.
test('endsWithinDays: a trial with 1 to 3 days left, not 0 or below, not a paid shop', () => {
  const trial = (n: number) => getSubscriptionInfo(plans, { ...baseTenant, subscription_status: 'trial', is_trial: true, trial_ends_at: day(n) }, NOW);
  expect([3, 1, 0, -2, 4].map((n) => endsWithinDays(trial(n), 3))).toEqual([true, true, false, false, false]);
  expect(endsWithinDays(getSubscriptionInfo(plans, { ...baseTenant, subscription_status: 'active', is_trial: false, subscription_end_date: day(2) }, NOW), 3)).toBe(false);
});
