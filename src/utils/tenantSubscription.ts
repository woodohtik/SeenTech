import type { Tenant, Plan } from '../types';

/** اسم الخطة المطابقة لـplanId، أو تسمية "خطة مخصصة" إن لم تُطابق أي خطة معروفة. */
export function getPlanName(plans: Plan[], planId: string, customPlanLabel: string): string {
  return plans.find((p) => p.id === planId)?.name || customPlanLabel;
}

/**
 * The shop's subscription as the server holds it
 * (seen-superadmin-audit-2026-12-10-task.md, phase 1 item 9 and phase 2 item 1):
 *  - trial        on a trial, trial_ends_at ahead
 *  - trial_ended  the trial ran out (the server locks it)
 *  - paid         a paid subscription, subscription_end_date ahead (or none)
 *  - paid_ended   a paid subscription past its end (its grace days, or locked)
 *  - disabled     the platform admin turned the shop off (tenants.status)
 */
export type SubscriptionState = 'trial' | 'trial_ended' | 'paid' | 'paid_ended' | 'disabled';

export interface SubscriptionInfo {
  state: SubscriptionState;
  isTrial: boolean;
  /** Days to the end: negative once it has passed; null when there is no end. */
  daysLeft: number | null;
  expiryDate: Date | null;
  progress: number;
}

const DAY = 86_400_000;
/** An old trial with no trial_ends_at: the 14 days it was given from joining. */
const LEGACY_TRIAL_DAYS = 14;

/**
 * Reads subscription_status, is_trial, trial_ends_at and subscription_end_date --
 * never a plan's name or price (a shop on a paid plan may be on a trial).
 */
export function getSubscriptionInfo(_plans: Plan[], tenant: Tenant, now: Date = new Date()): SubscriptionInfo {
  const status = tenant.subscription_status ?? 'trial';
  const isTrial = status === 'locked' ? tenant.is_trial !== false : status !== 'active' || tenant.is_trial === true;
  const created = new Date(tenant.createdAt);

  let end: Date | null;
  if (isTrial) {
    end = tenant.trial_ends_at ? new Date(tenant.trial_ends_at) : new Date(created.getTime() + LEGACY_TRIAL_DAYS * DAY);
  } else {
    end = tenant.subscription_end_date ? new Date(tenant.subscription_end_date) : null;
  }
  const daysLeft = end ? Math.ceil((end.getTime() - now.getTime()) / DAY) : null;
  const ended = status === 'locked' || (end !== null && end.getTime() < now.getTime());

  let state: SubscriptionState;
  if (tenant.status === 'inactive' || tenant.status === 'suspended') state = 'disabled';
  else if (isTrial) state = ended ? 'trial_ended' : 'trial';
  else state = ended ? 'paid_ended' : 'paid';

  // How far through the period: a trial from joining, a paid year back from its end.
  const start = isTrial ? created : end ? new Date(end.getTime() - 365 * DAY) : created;
  const span = end ? Math.max(1, end.getTime() - start.getTime()) : 1;
  const progress = end ? Math.min(100, Math.max(0, ((now.getTime() - start.getTime()) / span) * 100)) : 0;

  return { state, isTrial, daysLeft, expiryDate: end, progress };
}

/** A running trial that ends within `days` days (1 to `days`; an ended one is not «soon»). */
export function endsWithinDays(info: SubscriptionInfo, days: number): boolean {
  return info.state === 'trial' && info.daysLeft !== null && info.daysLeft > 0 && info.daysLeft <= days;
}
