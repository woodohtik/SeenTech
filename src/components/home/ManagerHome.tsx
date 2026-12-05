import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import Header from '../Header';
import { useStaff } from '../../contexts/StaffContext';
import { usePermissions } from '../../hooks/usePermissions';
import { useVerticalConfig } from '../../hooks/useVerticalConfig';
import { isOrdersModuleOn } from '../../services/verticalService';
import { dashboardAccess } from '../dashboard/dashboardAccess';
import { useDirection } from '../../lib/direction';
import { dueToday, lateByTailor, readyNotCollected, workshopLoad } from '../../utils/homeReadings';
import { useOpenOrders, useTodayMoney, useTodayShifts } from './useHomeData';
import { DueTodayCard } from './cards/DueTodayCard';
import { TodayAppointmentsCard } from './cards/TodayAppointmentsCard';
import { LateByTailorCard } from './cards/LateByTailorCard';
import { ReadyNotCollectedCard } from './cards/ReadyNotCollectedCard';
import { WorkshopLoadCard } from './cards/WorkshopLoadCard';
import { TodaySalesCard } from './cards/TodaySalesCard';
import { TodayShiftsCard } from './cards/TodayShiftsCard';
import { HomeEmpty } from './cards/HomeSection';

/**
 * The manager's and the branch manager's «الرئيسية»: today's operations
 * (seen-reports-by-role-study.md, section 3.2 and phase 3). A branch manager
 * reads their own branch (phase 2, in the database). Each part still needs
 * its own permission (phase 1): the orders' parts dashboard.orders and the
 * orders module, the money's dashboard.revenue. No profit margin here.
 */
export function ManagerHome({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation();
  const { dir } = useDirection();
  const { currentStaff } = useStaff();
  const { hasPermission } = usePermissions(currentStaff);
  const { workflowStages, modules } = useVerticalConfig();
  const cards = dashboardAccess(hasPermission, isOrdersModuleOn(modules));

  const open = useOpenOrders(cards.orders ? tenantId : '');
  const money = useTodayMoney(cards.revenue ? tenantId : '');
  const shifts = useTodayShifts(cards.revenue ? tenantId : '');

  const r = useMemo(() => {
    const orders = open.data?.orders ?? [];
    return {
      due: dueToday(orders, workflowStages),
      late: lateByTailor(orders, workflowStages),
      waiting: readyNotCollected(orders, workflowStages, open.data?.readySince ?? new Map()),
      load: workshopLoad(orders, workflowStages),
    };
  }, [open.data, workflowStages]);
  const names = open.data?.tailorNames ?? new Map<string, string>();

  return (
    <div className="space-y-6" dir={dir} data-testid="manager-home">
      <Header tenantId={tenantId} title={t('home.manager_title')} subtitle={t('home.manager_subtitle')} />
      {cards.orders && (
        <>
          <div className="grid grid-cols-1 main-640:grid-cols-2 main-1024:grid-cols-4 gap-4">
            <DueTodayCard due={r.due} />
            <TodayAppointmentsCard tenantId={tenantId} />
          </div>
          {open.isError ? <HomeEmpty>{t('home.load_failed')}</HomeEmpty> : open.isLoading ? <HomeEmpty>{t('home.loading')}</HomeEmpty> : (
            <>
              <div className="grid grid-cols-1 main-1024:grid-cols-2 gap-4">
                <LateByTailorCard rows={r.late} names={names} />
                <ReadyNotCollectedCard list={r.waiting} />
              </div>
              <WorkshopLoadCard load={r.load} names={names} stages={workflowStages} />
            </>
          )}
        </>
      )}
      {cards.revenue && (
        <div className="grid grid-cols-1 main-1024:grid-cols-2 gap-4">
          {money.data && <TodaySalesCard money={money.data} />}
          {shifts.data && <TodayShiftsCard shifts={shifts.data} />}
        </div>
      )}
    </div>
  );
}
