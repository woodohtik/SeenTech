import { isTrialPlanId } from '../utils/planTrial';

export interface PlanDates {
  plan_id?: string | null;
  subscription_end_date?: string | null;
  trial_ends_at?: string | null;
  created_at?: string | null;
}

const DAY_MS = 1000 * 60 * 60 * 24;

/**
 * The days left on the shop's trial or subscription: the page header's badge and, on the phone,
 * «المزيد» (seen-mobile-first-task.md). The end of the subscription, else of the trial, else 14 days
 * (a trial) or a year from the shop's start. Null when nothing says.
 */
export function planDaysLeft(row: PlanDates, now: Date): { days: number | null; isTrial: boolean } {
  const isTrial = isTrialPlanId(row.plan_id);
  const until = (iso: string) => Math.max(0, Math.ceil((new Date(iso).getTime() - now.getTime()) / DAY_MS));
  if (row.subscription_end_date) return { days: until(row.subscription_end_date), isTrial };
  if (row.trial_ends_at) return { days: until(row.trial_ends_at), isTrial };
  if (row.created_at) {
    const age = Math.floor((now.getTime() - new Date(row.created_at).getTime()) / DAY_MS);
    return { days: Math.max(0, (isTrial ? 14 : 365) - age), isTrial };
  }
  return { days: null, isTrial };
}
