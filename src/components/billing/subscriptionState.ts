import { subscriptionLock } from '../../lib/setupGate';
import { isTrialPlanId } from '../../utils/planTrial';
import { GRACE_DAYS } from '../SubscriptionExpiryBanner';
import type { SubscriptionPayment } from '../../lib/subscriptionReceipt';

/** What the subscription page shows (seen-subscription-page-redesign-task.md): read only, nothing here is sent. */
export type BillingPlan = {
  id: string; name: string; price: number; billing_period?: string | null; features?: string[] | null; max_staff?: number | null;
};
export type BillingTenant = {
  id?: string; name?: string | null; owner_uid?: string | null; owner_email?: string | null; plan_id?: string | null; status?: string | null;
  subscription_status?: string | null; subscription_end_date?: string | null; trial_ends_at?: string | null; created_at?: string | null;
  is_trial?: boolean | null; purge_at?: string | null; license_type?: string | null;
};
export type OnlineAttempt = { status: string; expires_at: string } | null;

const DAY = 86_400_000;
const TRIAL_DAYS = 14;
const time = (v: string | null | undefined): number | null => {
  const ms = v ? new Date(v).getTime() : NaN;
  return Number.isNaN(ms) ? null : ms;
};

export type SubscriptionState =
  | { kind: 'review' | 'locked' | 'failed' | 'suspended' | 'active' }
  | { kind: 'trial'; endsAt: Date; startedAt: Date; days: number }
  | { kind: 'ending'; days: number }
  /** lockAt is null once the grace days are over and the daily lock has not run yet. */
  | { kind: 'grace'; lockAt: Date | null };

/**
 * One state at a time, the most pressing first: money already sent (so nobody pays twice), then the lock, then an
 * online payment that did not go through and can still be tried again, then the end of the term.
 */
export function subscriptionState(tenant: BillingTenant, opts: { transferPending: boolean; lastOnline?: OnlineAttempt; now?: Date }): SubscriptionState {
  const now = opts.now ?? new Date();
  if (opts.transferPending) return { kind: 'review' };
  if (isLocked(tenant, now)) return { kind: 'locked' };
  if (opts.lastOnline?.status === 'failed' && (time(opts.lastOnline.expires_at) ?? 0) > now.getTime()) return { kind: 'failed' };
  if (tenant.status === 'suspended' || tenant.status === 'inactive') return { kind: 'suspended' };
  if (isTrialPlanId(tenant.plan_id)) {
    const created = time(tenant.created_at);
    const end = time(tenant.trial_ends_at) ?? (created ?? now.getTime()) + TRIAL_DAYS * DAY;
    const start = created !== null && created < end ? created : end - TRIAL_DAYS * DAY;
    return { kind: 'trial', endsAt: new Date(end), startedAt: new Date(start), days: Math.max(0, Math.ceil((end - now.getTime()) / DAY)) };
  }
  const end = time(tenant.subscription_end_date);
  if (end === null) return { kind: 'active' };
  if (end <= now.getTime()) {
    const lockAt = new Date(end + GRACE_DAYS * DAY);
    return { kind: 'grace', lockAt: lockAt > now ? lockAt : null };
  }
  const days = Math.ceil((end - now.getTime()) / DAY);
  return days <= 30 ? { kind: 'ending', days } : { kind: 'active' };
}

/** The app's own rule for the lock screen, and the database's word for a lock. */
export function isLocked(tenant: BillingTenant, now: Date = new Date()): boolean {
  const lock = subscriptionLock(tenant, now);
  return lock.isTrialExpired || lock.isSubscriptionExpired || tenant.subscription_status === 'locked' || tenant.subscription_status === 'purge_pending';
}

/** How much of the paid term has passed: from the receipt that covers today, or one term before the end. Null when unknown. */
export function termProgress(end: string | null | undefined, period: string | null | undefined, payments: SubscriptionPayment[], now: Date = new Date()): { start: Date; percent: number; days: number; passed: number } | null {
  const to = time(end);
  if (to === null || to <= now.getTime()) return null;
  const covering = payments.find((p) => (time(p.period_start) ?? Infinity) <= now.getTime() && (time(p.period_end) ?? 0) > now.getTime());
  let start = new Date(covering?.period_start ?? to);
  if (!covering) { if (period === 'month') start.setMonth(start.getMonth() - 1); else start.setFullYear(start.getFullYear() - 1); }
  if (start > now) start = now;
  const passed = now.getTime() - start.getTime();
  return { start, percent: Math.round((passed / (to - start.getTime())) * 100), days: Math.ceil((to - now.getTime()) / DAY), passed: Math.floor(passed / DAY) };
}

/** Paid online: yearly and priced -- the server refuses the rest -- and never for a lifetime licence. */
export const soldOnline = (plan: BillingPlan | undefined, tenant: BillingTenant | null): boolean =>
  !!plan && Number(plan.price) > 0 && plan.billing_period === 'year' && tenant?.license_type !== 'lifetime';

/** What can be paid for: the shop's own plan first, then the yearly ones, then the cheaper. */
export function payablePlans<P extends BillingPlan>(plans: P[], ownId: string | null | undefined): P[] {
  return plans.filter((p) => Number(p.price) > 0).sort((a, b) => Number(b.id === ownId) - Number(a.id === ownId)
    || Number(b.billing_period === 'year') - Number(a.billing_period === 'year') || Number(a.price) - Number(b.price));
}

/** The end after paying: a term from the later of today and the current end, as the database gives it. */
export function endAfterPaying(current: string | null | undefined, period: string | null | undefined = 'year', now: Date = new Date()): Date {
  const from = new Date(Math.max(time(current) ?? 0, now.getTime()));
  if (period === 'month') from.setMonth(from.getMonth() + 1); else from.setFullYear(from.getFullYear() + 1);
  return from;
}
