import React from 'react';
import type { PermissionKey } from '../../types';
import NewOrderAlert from '../NewOrderAlert';
import CelebrationProvider from '../celebrate/CelebrationProvider';
import FirstOrderGuide from '../guide/FirstOrderGuide';
import { useStaff } from '../../contexts/StaffContext';
import { useSetupState } from '../../hooks/useSetupState';

interface Props {
  tenantId: string | null | undefined;
  /** The super admin acting as the platform: none of the shop's own notices. */
  isActingAsSaaS: boolean;
  currentStaffId: string | undefined;
  hasPermission: (p: PermissionKey) => boolean;
}

/**
 * What floats over the app's pages for the shop: the new-order alert, the «مبروك» card
 * (seen-first-time-celebrations-task.md) and «دليل أول طلب» (seen-first-order-guide-task.md, on /start and
 * /orders/new). Its own file so Layout stays under its size cap.
 */
export default function ShellOverlays({ tenantId, isActingAsSaaS, currentStaffId, hasPermission }: Props) {
  const { currentStaff } = useStaff();
  const { needsOnboarding } = useSetupState(); // a subscribed shop's required setup first (guide, question 2)
  if (!tenantId || isActingAsSaaS) return null;
  return (
    <>
      <NewOrderAlert tenantId={tenantId} enabled={hasPermission('orders.view')} currentStaffId={currentStaffId} />
      <CelebrationProvider tenantId={tenantId} hasPermission={hasPermission} />
      {currentStaff && !needsOnboarding && <FirstOrderGuide tenantId={tenantId} staffId={currentStaff.id} role={currentStaff.role} />}
    </>
  );
}
