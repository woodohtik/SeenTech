import { expect, test } from 'vitest';
import { planDaysLeft } from './planDaysLeft';

// seen-mobile-first-task.md: the header's count of days, one function for the header and the phone's «المزيد».
const NOW = new Date('2026-12-15T09:00:00Z');

test('the subscription\'s end first, rounded up', () => {
  expect(planDaysLeft({ plan_id: 'basic', subscription_end_date: '2026-12-25T10:00:00Z', trial_ends_at: '2026-12-16T00:00:00Z' }, NOW)).toEqual({ days: 11, isTrial: false });
});

test('else the trial\'s end; never below 0', () => {
  expect(planDaysLeft({ plan_id: 'free', trial_ends_at: '2026-12-22T09:00:00Z' }, NOW)).toEqual({ days: 7, isTrial: true });
  expect(planDaysLeft({ plan_id: 'free', trial_ends_at: '2026-12-01T00:00:00Z' }, NOW)).toEqual({ days: 0, isTrial: true });
});

test('else 14 days from the start for a trial, a year for a plan', () => {
  expect(planDaysLeft({ plan_id: null, created_at: '2026-12-10T08:00:00Z' }, NOW)).toEqual({ days: 9, isTrial: true });
  expect(planDaysLeft({ plan_id: 'basic', created_at: '2026-12-10T08:00:00Z' }, NOW)).toEqual({ days: 360, isTrial: false });
});

test('nothing to count from: no number', () => {
  expect(planDaysLeft({ plan_id: 'free' }, NOW)).toEqual({ days: null, isTrial: true });
});
