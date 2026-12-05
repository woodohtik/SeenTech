import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarCheck, Wallet } from 'lucide-react';
import { useVerticalConfig } from '../../hooks/useVerticalConfig';
import { collectOnDelivery, readyDueToday, readyNotCollected, READY_NOT_COLLECTED_DAYS } from '../../utils/homeReadings';
import { useOpenOrders } from './useHomeData';
import { HomeEmpty } from './cards/HomeSection';
import { ReadyOrdersList } from './cards/ReadyNotCollectedCard';
import { TodayAppointmentsCard } from './cards/TodayAppointmentsCard';

/**
 * «مكتب الطلبات» (seen-reports-by-role-study.md, section 3.4): the cashier's
 * readings at the top of the orders page, where they work -- ready to hand
 * over today, to collect on hand-over, ready and not collected for 3 days,
 * today's fittings. Each ready order has «ذكّر العميل» (WhatsApp opens with
 * the shop's ready message; the cashier sends it). Folds away.
 */
export function OrdersDesk({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation();
  const { workflowStages } = useVerticalConfig();
  const open = useOpenOrders(tenantId);
  const r = useMemo(() => {
    const orders = open.data?.orders ?? [];
    return {
      today: readyDueToday(orders, workflowStages),
      collect: collectOnDelivery(orders, workflowStages),
      waiting: readyNotCollected(orders, workflowStages, open.data?.readySince ?? new Map()),
    };
  }, [open.data, workflowStages]);

  return (
    <details open className="group rounded-3xl border border-border bg-surface-muted/20" data-testid="orders-desk">
      <summary className="min-h-11 px-5 py-3 cursor-pointer font-black text-content select-none">{t('orders_desk.title')}</summary>
      <div className="px-4 pb-4 space-y-4">
        <div className="grid grid-cols-1 main-640:grid-cols-2 main-1024:grid-cols-4 gap-4">
          <TodayAppointmentsCard tenantId={tenantId} />
        </div>
        {open.isError ? <HomeEmpty>{t('home.load_failed')}</HomeEmpty> : open.isLoading ? <HomeEmpty>{t('home.loading')}</HomeEmpty> : (
          <div className="grid grid-cols-1 main-1024:grid-cols-3 gap-4">
            <ReadyOrdersList list={r.today} testId="desk-ready-today" title={t('orders_desk.ready_today')} empty={t('orders_desk.nothing_ready_today')}
              icon={<CalendarCheck size={18} className="text-success" aria-hidden="true" />} />
            <ReadyOrdersList list={r.collect} testId="desk-collect" title={t('orders_desk.collect')} empty={t('orders_desk.nothing_to_collect')}
              icon={<Wallet size={18} className="text-brand" aria-hidden="true" />} />
            <ReadyOrdersList list={r.waiting} testId="desk-ready-waiting" title={t('home.ready_not_collected', { days: READY_NOT_COLLECTED_DAYS })} empty={t('home.nothing_waiting')} />
          </div>
        )}
      </div>
    </details>
  );
}
