import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import Header from '../Header';
import { useStaff } from '../../contexts/StaffContext';
import { usePermissions } from '../../hooks/usePermissions';
import { useVerticalConfig } from '../../hooks/useVerticalConfig';
import { isOrdersModuleOn } from '../../services/verticalService';
import { readTenantRow } from '../../lib/tenantRow';
import { useDirection } from '../../lib/direction';
import { dashboardAccess } from '../dashboard/dashboardAccess';
import { useReportsData } from '../reports/useReportsData';
import { profitForRange } from '../reports/profitLoss';
import { monthToDate } from './moneyReadings';
import { fromReadings, useOpenOrderReadings } from './openOrderReadings';
import { lateList, useBranchComparison, useTodayVsLastWeek } from './owner/ownerReadings';
import { BranchComparisonCard, CollectedTodayCard, LateOrdersCard, ProfitMarginCard, TodayVsLastWeekCard } from './owner/OwnerCards';
import { DebtAgingCard } from './cards/DebtAgingCard';
import { ReadyNotCollectedCard } from './cards/ReadyNotCollectedCard';
import { HomeEmpty } from './cards/HomeSection';
import { ReferralButton } from './ReferralButton';
import { NotificationsBell } from './owner/NotificationsBell';
import { DeleteTestDataButton } from './owner/DeleteTestDataButton';
import { SubscriptionNotice } from './owner/SubscriptionNotice';
import { OwnerRevenueSection } from './owner/OwnerRevenueSection';

/**
 * The owner's «الرئيسية» (seen-role-readings-gaps-task.md, Q1), in this order
 * and nothing else: net sales today against the same day last week, today's
 * money in by method, what is owed by age, the late orders, the ready and not
 * collected, the month's estimated margin, the branches side by side (more
 * than one), then the revenue chart. Every figure comes from the functions
 * the reports read. Each card by its own permission (dashboardAccess): the
 * money's dashboard.revenue, the orders' dashboard.orders and the module.
 * The admin gets the same page without the subscription notice.
 * What it used to show besides is in the reports (Q2); «يحتاج انتباهك» and
 * «ملخص الأسبوع» are not on it (Q3).
 */
export function OwnerHome({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation();
  const { dir } = useDirection();
  const { currentStaff } = useStaff();
  const { hasPermission } = usePermissions(currentStaff);
  const { workflowStages, modules } = useVerticalConfig();
  const cards = dashboardAccess(hasPermission, isOrdersModuleOn(modules));
  const isAdmin = currentStaff?.role === 'admin';

  const tenant = useQuery({ queryKey: ['home_tenant_row', tenantId], enabled: !!tenantId, staleTime: 5 * 60_000, queryFn: async () => (await readTenantRow(tenantId)).data });
  const today = useTodayVsLastWeek(cards.revenue ? tenantId : '');
  const open = useOpenOrderReadings(cards.orders ? tenantId : '');
  // The reports' own data and calculation (one cache with the reports page).
  const reports = useReportsData(tenantId, cards.revenue, t, 'all');
  const branches = useBranchComparison(cards.revenue || cards.orders ? tenantId : '');

  const r = useMemo(() => (open.data ? fromReadings(open.data.raw, open.data.orders, workflowStages) : null), [open.data, workflowStages]);
  const late = useMemo(() => (open.data ? lateList(open.data.raw, open.data.orders) : null), [open.data]);
  const profit = useMemo(() => {
    if (!reports.data) return null;
    const { from, to } = monthToDate();
    return profitForRange(reports.data, { start: from, end: to });
  }, [reports.data]);

  const failed = <HomeEmpty>{t('home.load_failed')}</HomeEmpty>;
  const loading = <HomeEmpty>{t('home.loading')}</HomeEmpty>;
  return (
    <div className="space-y-6" dir={dir} data-testid="owner-home">
      <Header tenantId={tenantId} title={t('dashboard.title')} subtitle={t('dashboard.subtitle', { name: (tenant.data as any)?.name || t('common.tailor_system') })}>
        <div className="flex flex-wrap items-center gap-2 main-640:gap-3 justify-end">
          <DeleteTestDataButton tenantId={tenantId} />
          <ReferralButton />
          <NotificationsBell tenantId={tenantId} />
        </div>
      </Header>
      {!isAdmin && <SubscriptionNotice tenantId={tenantId} />}

      {cards.revenue && (today.isError ? failed : !today.data ? loading : (
        <div className="grid grid-cols-1 main-640:grid-cols-2 main-1024:grid-cols-3 gap-4">
          <TodayVsLastWeekCard reading={today.data} />
          <CollectedTodayCard collected={today.data.today.collected} />
          <DebtAgingCard aging={today.data.today.aging} />
        </div>
      ))}

      {cards.orders && (open.isError ? failed : !r || !late ? loading : (
        <div className="grid grid-cols-1 main-1024:grid-cols-2 gap-4">
          <LateOrdersCard late={late} />
          <ReadyNotCollectedCard list={r.waiting} withCount />
        </div>
      ))}

      {cards.revenue && (reports.isError ? failed : !profit ? loading : <ProfitMarginCard pl={profit} />)}

      {(branches.data?.length ?? 0) > 1 && <BranchComparisonCard rows={branches.data!} money={cards.revenue} orders={cards.orders} />}

      {cards.revenue && <OwnerRevenueSection tenantId={tenantId} />}
    </div>
  );
}
