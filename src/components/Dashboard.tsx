import React from 'react';
import DashboardOwner from './DashboardOwner';
import PageSkeleton from './PageSkeleton';
import { useStaff } from '../contexts/StaffContext';
import { homeLayoutFor } from './home/homeLayout';
import { ManagerHome } from './home/ManagerHome';
import { AccountantHome } from './home/AccountantHome';
import { WarehouseHome } from './home/WarehouseHome';

interface DashboardProps {
  tenantId: string;
}

/**
 * «الرئيسية», chosen by the employee's job (seen-reports-by-role-study.md,
 * phase 3, ف12; home/homeLayout.ts): the manager and the branch manager open
 * today's operations, the accountant the money, the warehouse keeper the
 * stock; the owner, and anyone else, the shop's page, whose
 * cards follow their permissions. With no staff row (the shop's own
 * account), the owner's.
 */
export default function Dashboard({ tenantId }: DashboardProps) {
  const { currentStaff } = useStaff();
  const layout = homeLayoutFor(currentStaff?.role);
  return (
    <React.Suspense fallback={<PageSkeleton />}>
      {layout === 'manager' ? <ManagerHome tenantId={tenantId} />
        : layout === 'accountant' ? <AccountantHome tenantId={tenantId} />
        : layout === 'warehouse' ? <WarehouseHome tenantId={tenantId} />
        : <DashboardOwner tenantId={tenantId} />}
    </React.Suspense>
  );
}
