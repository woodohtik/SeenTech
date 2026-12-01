import { useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { retryPendingReferralOnce } from '../lib/referralSignup';

/**
 * A referral code kept in this browser but not recorded at sign-up (the
 * network failed) is tried once more per session when the shop's owner is
 * signed in (seen-referral-program-fix-unify-task.md, phase 1 item 4).
 * Mounted by the page header the owner meets right after signing in.
 */
export function useReferralRetry() {
  const { user, userRole, tenantId } = useAuth();
  const ownerShop = user && userRole === 'owner' && tenantId && tenantId !== 'saas' && tenantId !== 'super_admin' ? tenantId : null;
  useEffect(() => {
    if (ownerShop) void retryPendingReferralOnce(ownerShop);
  }, [ownerShop]);
}
