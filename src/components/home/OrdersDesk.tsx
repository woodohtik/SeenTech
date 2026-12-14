import { isMobileShell } from '../../lib/shellLayout';
import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarCheck, Wallet } from 'lucide-react';
import { useVerticalConfig } from '../../hooks/useVerticalConfig';
import { fromReadings, useOpenOrderReadings } from './openOrderReadings';
import { HomeFailed } from './cards/HomeSection';
import { ReadingGrid } from '../readings/ReadingGrid';
import { ReadingSkeleton } from '../readings/ReadingSkeleton';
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
  // Counted in the database (seen-reports-by-role-study.md, phase 5a).
  const open = useOpenOrderReadings(tenantId);
  const r = useMemo(() => (open.data ? fromReadings(open.data.raw, open.data.orders, workflowStages) : null), [open.data, workflowStages]);

  return (
    // Folded on the phone: the orders come first there (seen-mobile-first-task.md, rule 3).
    <details open={typeof window === 'undefined' || !isMobileShell(window.innerWidth)} className="group rounded-2xl border border-border bg-surface-muted/20" data-testid="orders-desk">
      <summary className="min-h-11 px-5 py-3 cursor-pointer font-black text-content select-none">{t('orders_desk.title')}</summary>
      <div className="px-4 pb-4 space-y-4">
        <ReadingGrid kind="kpis">
          <TodayAppointmentsCard tenantId={tenantId} />
        </ReadingGrid>
        {open.isError ? <HomeFailed /> : !r ? <ReadingSkeleton /> : (
          <ReadingGrid kind="cards" className="main-1280:grid-cols-3">
            <ReadyOrdersList list={r.readyToday} testId="desk-ready-today" title={t('orders_desk.ready_today')} empty={t('orders_desk.nothing_ready_today')}
              icon={<CalendarCheck aria-hidden="true" />} />
            <ReadyOrdersList list={r.collect} testId="desk-collect" title={t('orders_desk.collect')} empty={t('orders_desk.nothing_to_collect')}
              icon={<Wallet aria-hidden="true" />} />
            <ReadyOrdersList list={r.waiting} testId="desk-ready-waiting" title={t('home.ready_not_collected', { days: r.waiting.days })} empty={t('home.nothing_waiting')} />
          </ReadingGrid>
        )}
      </div>
    </details>
  );
}
