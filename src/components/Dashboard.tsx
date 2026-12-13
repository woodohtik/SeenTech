import React from 'react';
import PageSkeleton from './PageSkeleton';
import { useStaff } from '../contexts/StaffContext';
import { homeLayoutFor } from './home/homeLayout';
import { ManagerHome } from './home/ManagerHome';
import { AccountantHome } from './home/AccountantHome';
import { WarehouseHome } from './home/WarehouseHome';
import { OwnerHome } from './home/OwnerHome';
import { StaleShiftNotice } from './sales/StaleShiftBanner';

interface DashboardProps {
  tenantId: string;
}

/**
 * «الرئيسية», chosen by the employee's job (seen-reports-by-role-study.md,
 * phase 3, ف12; home/homeLayout.ts): the manager and the branch manager open
 * today's operations, the accountant the money, the warehouse keeper the
 * stock; the owner, and anyone else, the owner's page (OwnerHome,
 * seen-role-readings-gaps-task.md), whose cards follow their permissions. With no staff row (the shop's own
 * account), the owner's.
 */
export default function Dashboard({ tenantId }: DashboardProps) {
  const { currentStaff } = useStaff();
  const layout = homeLayoutFor(currentStaff?.role);
  return (
    <React.Suspense fallback={<PageSkeleton />}>
      {/* A shift left open over a day (seen-full-live-test-2026-12-13-task.md, م3); not for the warehouse keeper. */}
      {layout !== 'warehouse' && <StaleShiftNotice tenantId={tenantId} />}
      {layout === 'manager' ? <ManagerHome tenantId={tenantId} />
        : layout === 'accountant' ? <AccountantHome tenantId={tenantId} />
        : layout === 'warehouse' ? <WarehouseHome tenantId={tenantId} />
        : <OwnerHome tenantId={tenantId} />}
    </React.Suspense>
  );
}
