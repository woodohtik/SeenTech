import { useAuth } from '../contexts/AuthContext';
import { setupGate, type SetupGate } from '../lib/setupGate';

/**
 * The shop's setup state for whoever is signed in (seen-trial-skip-setup-task.md): App's gate, the
 * «أكمل تهيئة حسابك» bar, the tour and the billing page all read it from here. The shop's row (with
 * plan_price and setup_pending) comes with the identity, so nothing is fetched.
 */
export function useSetupState(): SetupGate & { isOwner: boolean } {
  const { user, isApproved, userRole, tenantId, onboardingStep, hasNoProfile, currentUserStaff } = useAuth();
  const tenant = (currentUserStaff as { tenant?: Parameters<typeof setupGate>[0]['tenant'] } | null)?.tenant ?? null;
  return {
    ...setupGate({ user, isApproved, userRole, tenantId, onboardingStep, hasNoProfile, tenant }),
    isOwner: userRole === 'owner',
  };
}
