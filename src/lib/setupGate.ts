/**
 * Who must finish the shop's setup before anything else, and who works with it unfinished
 * (seen-trial-skip-setup-task.md, phase 3). The trial and subscription locks moved here from
 * App.tsx unchanged.
 *
 * - A shop on the free plan (plan price 0) works before its setup: `setupPending`, and the
 *   «أكمل تهيئة حسابك» bar after its first order.
 * - Once it subscribes to a paid plan (price > 0, subscription_status 'active') with the setup
 *   unfinished, the setup screen is required (`needsOnboarding`, `subscribedSetup`).
 * - No shop or no profile: the setup screen, as before.
 */

type TenantLike = {
  plan_id?: string | null;
  plan_price?: number | string | null;
  subscription_status?: string | null;
  setup_pending?: boolean | null;
  trial_ends_at?: string | null;
  created_at?: string | null;
} | null | undefined;

/** A free or trial plan by its id: what the app used before the identity carried the price. */
export function isFreePlanId(planId: string | null | undefined): boolean {
  const id = planId || '';
  return !id || id === 'free' || id.includes('trial');
}

/** Paid = the plan's price above 0 (get_session_identity's plan_price); without it, by the plan id. */
export function isPaidPlan(tenant: TenantLike): boolean {
  if (!tenant) return false;
  const price = tenant.plan_price;
  if (price !== null && price !== undefined && price !== '' && !Number.isNaN(Number(price))) return Number(price) > 0;
  return !isFreePlanId(tenant.plan_id);
}

const MANAGER_ROLES = new Set(['admin', 'manager']);

export interface SetupGateInput {
  user: unknown;
  isApproved: boolean;
  userRole: string | null | undefined;
  tenantId: string | null | undefined;
  onboardingStep: number;
  hasNoProfile: boolean;
  tenant: TenantLike;
}

export interface SetupGate {
  /** The setup screen first (/onboarding), nothing else. */
  needsOnboarding: boolean;
  /** Works, with the setup unfinished: the bar, «أكمل الآن» on /setup. */
  setupPending: boolean;
  /** Required because the shop subscribed to a paid plan: the orange bar over the setup screen. */
  subscribedSetup: boolean;
}

export function setupGate({ user, isApproved, userRole, tenantId, onboardingStep, hasNoProfile, tenant }: SetupGateInput): SetupGate {
  if (!user) return { needsOnboarding: false, setupPending: false, subscribedSetup: false };
  const isOwner = userRole === 'owner';
  const ownerUnfinished = isOwner && onboardingStep > 0 && onboardingStep < 4;
  const subscribed = isPaidPlan(tenant) && tenant?.subscription_status === 'active';
  const subscribedSetup = !!(isApproved && tenantId && ownerUnfinished && subscribed);
  const needsOnboarding = (isApproved && isOwner && (!tenantId || subscribedSetup)) || hasNoProfile;
  const unfinished = ownerUnfinished || (MANAGER_ROLES.has(userRole || '') && tenant?.setup_pending === true);
  const setupPending = !!(isApproved && tenantId && !needsOnboarding && unfinished);
  return { needsOnboarding: !!needsOnboarding, setupPending, subscribedSetup };
}

/** The trial and subscription locks (moved from App.tsx unchanged). */
export function subscriptionLock(tenant: TenantLike, now: Date = new Date()): { isTrialExpired: boolean; isSubscriptionExpired: boolean } {
  let isTrialExpired = false;
  let isSubscriptionExpired = false;
  if (!tenant) return { isTrialExpired, isSubscriptionExpired };
  const trialEndsAt = tenant.trial_ends_at ? new Date(tenant.trial_ends_at) : null;
  const hasActiveTrial = trialEndsAt ? trialEndsAt > now : false;
  const isFreePlan = isFreePlanId(tenant.plan_id);
  // Paid-subscription lifecycle lives in subscription_status (trial/active/locked/purge_pending;
  // trial_lock_sweep and app_current_tenant_id set and read it). tenant.status is another column.
  const hasActiveSubscription = !isFreePlan && tenant.subscription_status === 'active';
  const isLockedOrPurging = tenant.subscription_status === 'locked' || tenant.subscription_status === 'purge_pending';
  if (!hasActiveSubscription && !hasActiveTrial) {
    if (isFreePlan) {
      // Free plan: expired if trial_ends_at is past, or 14 days from creation without one.
      if (trialEndsAt) {
        if (trialEndsAt <= now) isTrialExpired = true;
      } else if (tenant.created_at) {
        const diffDays = (now.getTime() - new Date(tenant.created_at).getTime()) / (1000 * 60 * 60 * 24);
        if (diffDays > 14) isTrialExpired = true;
      }
    } else if (isLockedOrPurging) {
      isSubscriptionExpired = true;
    }
  }
  return { isTrialExpired, isSubscriptionExpired };
}
