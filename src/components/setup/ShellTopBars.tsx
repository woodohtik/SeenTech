import React from 'react';
import { useNavigate } from 'react-router-dom';
import SetupChecklistBar from '../SetupChecklistBar';
import SubscriptionExpiryBanner from '../SubscriptionExpiryBanner';
import SetupPendingBar from './SetupPendingBar';
import { useSetupState } from '../../hooks/useSetupState';
import { useShopHasOrders } from '../../hooks/useShopHasOrders';
import { useAuth } from '../../contexts/AuthContext';
import { useShowcaseShop } from '../../lib/showcaseShop';

const SEES_SETUP_BAR = new Set(['owner', 'admin', 'manager']);

/**
 * The bars over every page's content (moved out of Layout.tsx). One at a time
 * (seen-trial-skip-setup-task.md, question 4): while the shop's setup is unfinished, the
 * «أكمل تهيئة حسابك» bar after its first order (owner and manager); once finished, the
 * «البداية السريعة» bar as before. The subscription warning (P5, PLATFORM-02) as before.
 */
export default function ShellTopBars({ tenantId, hidden, showChecklist, canViewBilling, hasPermission }: {
  tenantId: string | null | undefined;
  /** The order page, the super admin's own view, or impersonating: no bars. */
  hidden: boolean;
  /** The quick-start bar, after the tour was seen (as before). */
  showChecklist: boolean;
  canViewBilling: boolean;
  hasPermission: (key: string) => boolean;
}) {
  const navigate = useNavigate();
  const { setupPending, isOwner } = useSetupState();
  const { userRole, onboardingStep } = useAuth();
  // Steps left of the three (step 4 = done); a manager does not see the owner's step.
  const steps = isOwner && onboardingStep >= 1 && onboardingStep <= 3 ? 4 - onboardingStep : 3;
  const hasOrders = useShopHasOrders(setupPending ? tenantId : null);
  const showcase = useShowcaseShop(); // «محل عرض» (seen-showcase-shop-task.md): none of these bars
  if (hidden || showcase) return null;
  return (
    <>
      {setupPending ? (
        hasOrders && SEES_SETUP_BAR.has(userRole || '') && (
          <SetupPendingBar kind="trial" steps={steps} onAct={isOwner ? () => navigate('/setup') : undefined} />
        )
      ) : (
        showChecklist && <SetupChecklistBar tenantId={tenantId} hasPermission={hasPermission} />
      )}
      {canViewBilling && <SubscriptionExpiryBanner tenantId={tenantId} />}
    </>
  );
}
