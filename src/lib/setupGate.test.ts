import { describe, expect, it } from 'vitest';
import { isPaidPlan, setupGate, subscriptionLock } from './setupGate';

// seen-trial-skip-setup-task.md, phase 3: who must finish the setup first, and who works with it unfinished.
const owner = { user: { id: 'u1' }, isApproved: true, userRole: 'owner', tenantId: 't1', hasNoProfile: false };
const free = { plan_id: 'free', plan_price: 0, subscription_status: 'trial' };
const paid = { plan_id: 'basic', plan_price: 999, subscription_status: 'active' };

describe('isPaidPlan', () => {
  it('reads the plan price when the identity has it', () => {
    expect(isPaidPlan({ plan_id: 'free', plan_price: 0 })).toBe(false);
    expect(isPaidPlan({ plan_id: 'basic', plan_price: '999.00' })).toBe(true);
    // a free plan activated by the super admin under any id is still free
    expect(isPaidPlan({ plan_id: 'gift', plan_price: 0 })).toBe(false);
  });
  it('falls back on the plan id without a price', () => {
    expect(isPaidPlan({ plan_id: 'free' })).toBe(false);
    expect(isPaidPlan({ plan_id: 'trial_14' })).toBe(false);
    expect(isPaidPlan({ plan_id: 'basic' })).toBe(true);
    expect(isPaidPlan(null)).toBe(false);
  });
});

describe('setupGate', () => {
  it('free plan, setup unfinished: works, with the setup pending (even activated by the super admin)', () => {
    const g = setupGate({ ...owner, onboardingStep: 1, tenant: free });
    expect(g).toEqual({ needsOnboarding: false, setupPending: true, subscribedSetup: false });
    const activated = setupGate({ ...owner, onboardingStep: 2, tenant: { ...free, subscription_status: 'active' } });
    expect(activated.needsOnboarding).toBe(false);
    expect(activated.setupPending).toBe(true);
  });

  it('paid plan, subscribed, setup unfinished: the setup is required', () => {
    expect(setupGate({ ...owner, onboardingStep: 1, tenant: paid })).toEqual({ needsOnboarding: true, setupPending: false, subscribedSetup: true });
  });

  it('a paid plan not active (still in trial) is not forced', () => {
    const g = setupGate({ ...owner, onboardingStep: 1, tenant: { ...paid, subscription_status: 'trial' } });
    expect(g.needsOnboarding).toBe(false);
    expect(g.setupPending).toBe(true);
  });

  it('no shop, or no profile: the setup is required, as before', () => {
    expect(setupGate({ ...owner, tenantId: null, onboardingStep: 1, tenant: null }).needsOnboarding).toBe(true);
    expect(setupGate({ ...owner, isApproved: false, tenantId: null, onboardingStep: 1, tenant: null, hasNoProfile: true }).needsOnboarding).toBe(true);
  });

  it('setup finished: nothing', () => {
    expect(setupGate({ ...owner, onboardingStep: 4, tenant: paid })).toEqual({ needsOnboarding: false, setupPending: false, subscribedSetup: false });
    expect(setupGate({ ...owner, onboardingStep: 4, tenant: { ...free, setup_pending: false } }).setupPending).toBe(false);
  });

  it('a manager learns it from the shop (setup_pending), and is never forced', () => {
    const manager = { ...owner, userRole: 'admin', onboardingStep: 4 };
    expect(setupGate({ ...manager, tenant: { ...free, setup_pending: true } })).toEqual({ needsOnboarding: false, setupPending: true, subscribedSetup: false });
    expect(setupGate({ ...manager, tenant: { ...paid, setup_pending: true } }).needsOnboarding).toBe(false);
    expect(setupGate({ ...manager, tenant: { ...free, setup_pending: false } }).setupPending).toBe(false);
  });

  it('other staff: nothing', () => {
    expect(setupGate({ ...owner, userRole: 'tailor', onboardingStep: 4, tenant: { ...free, setup_pending: true } }).setupPending).toBe(false);
  });

  it('signed out: nothing', () => {
    expect(setupGate({ ...owner, user: null, onboardingStep: 1, tenant: free })).toEqual({ needsOnboarding: false, setupPending: false, subscribedSetup: false });
  });
});

describe('subscriptionLock (unchanged from App.tsx)', () => {
  const now = new Date('2027-01-10T00:00:00Z');
  it('a free plan past its trial end is locked; inside it is not', () => {
    expect(subscriptionLock({ plan_id: 'free', trial_ends_at: '2027-01-01T00:00:00Z' }, now).isTrialExpired).toBe(true);
    expect(subscriptionLock({ plan_id: 'free', trial_ends_at: '2027-01-20T00:00:00Z' }, now).isTrialExpired).toBe(false);
  });
  it('a free plan without an end date: 14 days from creation', () => {
    expect(subscriptionLock({ plan_id: 'free', created_at: '2026-12-01T00:00:00Z' }, now).isTrialExpired).toBe(true);
    expect(subscriptionLock({ plan_id: 'free', created_at: '2027-01-05T00:00:00Z' }, now).isTrialExpired).toBe(false);
  });
  it('a paid plan: active is open, locked is locked', () => {
    expect(subscriptionLock({ plan_id: 'basic', subscription_status: 'active' }, now)).toEqual({ isTrialExpired: false, isSubscriptionExpired: false });
    expect(subscriptionLock({ plan_id: 'basic', subscription_status: 'locked' }, now).isSubscriptionExpired).toBe(true);
  });
});
