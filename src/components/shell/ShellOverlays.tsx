import React from 'react';
import type { PermissionKey } from '../../types';
import NewOrderAlert from '../NewOrderAlert';
import CelebrationProvider from '../celebrate/CelebrationProvider';

interface Props {
  tenantId: string | null | undefined;
  /** The super admin acting as the platform: none of the shop's own notices. */
  isActingAsSaaS: boolean;
  currentStaffId: string | undefined;
  hasPermission: (p: PermissionKey) => boolean;
}

/**
 * What floats over the app's pages for the shop: the new-order alert, and the «مبروك» card
 * (seen-first-time-celebrations-task.md). Its own file so Layout stays under its size cap.
 */
export default function ShellOverlays({ tenantId, isActingAsSaaS, currentStaffId, hasPermission }: Props) {
  if (!tenantId || isActingAsSaaS) return null;
  return (
    <>
      <NewOrderAlert tenantId={tenantId} enabled={hasPermission('orders.view')} currentStaffId={currentStaffId} />
      <CelebrationProvider tenantId={tenantId} hasPermission={hasPermission} />
    </>
  );
}
