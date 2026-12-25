import React from 'react';
import type { PermissionKey } from '../../types';
import NewOrderAlert from '../NewOrderAlert';
import CelebrationProvider from '../celebrate/CelebrationProvider';
import FirstOrderGuide from '../guide/FirstOrderGuide';
import { useStaff } from '../../contexts/StaffContext';
import { useSetupState } from '../../hooks/useSetupState';
import { useShowcaseShop } from '../../lib/showcaseShop';

interface Props {
  tenantId: string | null | undefined;
  /** The super admin acting as the platform: none of the shop's own notices. */
  isActingAsSaaS: boolean;
  currentStaffId: string | undefined;
  hasPermission: (p: PermissionKey) => boolean;
  /** Salem's panel is open: the «مبروك» card waits for it to close. */
  assistantOpen?: boolean;
}

/**
 * What floats over the app's pages for the shop: the new-order alert, the «مبروك» card
 * (seen-first-time-celebrations-task.md) and «دليل أول طلب» (seen-first-order-guide-task.md, on /start and
 * /orders/new). Its own file so Layout stays under its size cap.
 */
export default function ShellOverlays({ tenantId, isActingAsSaaS, currentStaffId, hasPermission, assistantOpen = false }: Props) {
  const { currentStaff } = useStaff();
  const { needsOnboarding } = useSetupState(); // a subscribed shop's required setup first (guide, question 2)
  const showcase = useShowcaseShop(); // «محل عرض»: no «مبروك» and no guide (seen-showcase-shop-task.md)
  if (!tenantId || isActingAsSaaS) return null;
  return (
    <>
      <NewOrderAlert tenantId={tenantId} enabled={hasPermission('orders.view')} currentStaffId={currentStaffId} />
      {!showcase && <CelebrationProvider tenantId={tenantId} hasPermission={hasPermission} held={assistantOpen} />}
      {currentStaff && !needsOnboarding && !showcase && <FirstOrderGuide tenantId={tenantId} staffId={currentStaff.id} role={currentStaff.role} />}
    </>
  );
}
