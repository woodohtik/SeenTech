import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlarmClock, ArrowDownRight, ArrowUpRight, Building2, Percent, TrendingUp, Wallet } from 'lucide-react';
import { HomeEmpty, HomeSection } from '../cards/HomeSection';
import { OrdersListDialog } from '../cards/OrdersListDialog';
import { PriceDisplay } from '../../PriceDisplay';
import { cn } from '../../../lib/utils';
import type { HomeOrder } from '../../../utils/homeReadings';
import type { ProfitAndLoss } from '../../reports/profitLoss';
import { onTimeRate, type BranchRow, type TodayVsLastWeek } from './ownerReadings';

/** The owner's cards (seen-role-readings-gaps-task.md, Q1): each a number from the reports' own functions. */

/** 1. Net sales today, against the same day last week up to this hour. */
export function TodayVsLastWeekCard({ reading }: { reading: TodayVsLastWeek }) {
  const { t } = useTranslation();
  const { change } = reading;
  const up = change !== null && change >= 0;
  return (
    <HomeSection testId="owner-today-vs-last-week" title={t('home.owner.net_today')} icon={<TrendingUp size={18} className="text-brand" aria-hidden="true" />}>
      <p className="text-2xl font-black text-content"><PriceDisplay amount={reading.today.netSales} /></p>
      {change === null ? <HomeEmpty>{t('home.owner.no_comparison')}</HomeEmpty> : (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <span data-testid="owner-change" className={cn('inline-flex items-center gap-1 font-black tabular-nums', up ? 'text-success' : 'text-danger')}>
            {up ? <ArrowUpRight size={16} aria-hidden="true" /> : <ArrowDownRight size={16} aria-hidden="true" />}
            <span className="sr-only">{up ? t('home.owner.up') : t('home.owner.down')}</span>
            <span dir="ltr">{`${up ? '+' : ''}${change}%`}</span>
          </span>
        </p>
      )}
      <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
        <span className="font-bold text-content-muted">{t('home.owner.vs_last_week')}</span>
        <span className="font-black text-content"><PriceDisplay amount={reading.lastWeek.netSales} /></span>
      </p>
    </HomeSection>
  );
}

const MAIN_METHODS = ['cash', 'network', 'bank_transfer'];

/** 2. Money in today: cash, network and transfer always, any other method that has money. */
export function CollectedTodayCard({ collected }: { collected: Record<string, number> }) {
  const { t } = useTranslation();
  const others = Object.keys(collected).filter((m) => !MAIN_METHODS.includes(m) && (collected[m] || 0) !== 0);
  const total = Object.values(collected).reduce((s, v) => s + (Number(v) || 0), 0);
  return (
    <HomeSection testId="owner-collected-today" title={t('home.owner.collected_today')} icon={<Wallet size={18} className="text-brand" aria-hidden="true" />}
      action={<span className="text-sm font-black text-content"><PriceDisplay amount={total} /></span>}>
      <ul className="space-y-1">
        {[...MAIN_METHODS, ...others].map((m) => (
          <li key={m} className="flex items-center justify-between gap-3 text-sm min-h-8">
            <span className="font-bold text-content">{t(`common.payment_methods.${m}`, m)}</span>
            <span className="font-black text-content"><PriceDisplay amount={collected[m] || 0} /></span>
          </li>
        ))}
      </ul>
    </HomeSection>
  );
}

/** 4. Late orders: how many, what they still owe; the list opens on a tap. */
export function LateOrdersCard({ late }: { late: { count: number; remaining: number; orders: HomeOrder[] } }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <HomeSection testId="owner-late" title={t('home.owner.late_title')} icon={<AlarmClock size={18} className="text-danger" aria-hidden="true" />}>
      {late.count === 0 ? <HomeEmpty>{t('home.nothing_late')}</HomeEmpty> : (
        <>
          <button type="button" onClick={() => setOpen(true)}
            className="w-full min-h-11 flex flex-wrap items-baseline justify-between gap-x-3 rounded-xl px-3 py-2 text-start hover:bg-surface-muted">
            <span className="text-2xl font-black text-danger tabular-nums">{t('home.owner.late_count', { count: late.count })}</span>
            <span className="text-sm font-bold text-brand underline">{t('home.open_list')}</span>
          </button>
          <p className="flex items-baseline justify-between gap-3 text-sm">
            <span className="font-bold text-content-muted">{t('home.owner.late_remaining')}</span>
            <span className="font-black text-content"><PriceDisplay amount={late.remaining} /></span>
          </p>
          {open && <OrdersListDialog title={t('home.owner.late_title')} orders={late.orders} onClose={() => setOpen(false)} />}
        </>
      )}
    </HomeSection>
  );
}

/** 6. The month's estimated margin: the reports' «الأرباح والخسائر» for the month so far. */
export function ProfitMarginCard({ pl }: { pl: ProfitAndLoss }) {
  const { t } = useTranslation();
  return (
    <HomeSection testId="owner-profit-margin" title={t('home.owner.profit_title')} icon={<Percent size={18} className="text-brand" aria-hidden="true" />}>
      {pl.netSalesExclVat <= 0 ? <HomeEmpty>{t('home.owner.no_sales_month')}</HomeEmpty> : (
        <>
          <p className={cn('text-2xl font-black tabular-nums', pl.netMargin >= 0 ? 'text-success' : 'text-danger')} dir="ltr">{`${pl.netMargin.toFixed(1)}%`}</p>
          <p className="flex items-baseline justify-between gap-3 text-sm">
            <span className="font-bold text-content-muted">{t('home.owner.net_profit')}</span>
            <span className="font-black text-content"><PriceDisplay amount={pl.netProfit} /></span>
          </p>
          <p className="flex items-baseline justify-between gap-3 text-sm">
            <span className="font-bold text-content-muted">{t('home.owner.net_sales_ex_vat')}</span>
            <span className="font-black text-content"><PriceDisplay amount={pl.netSalesExclVat} /></span>
          </p>
        </>
      )}
      <p className="text-sm text-content-muted">{t('home.owner.profit_note')}</p>
    </HomeSection>
  );
}

/** 7. The branches side by side (only with more than one). */
export function BranchComparisonCard({ rows, money, orders }: { rows: BranchRow[]; money: boolean; orders: boolean }) {
  const { t } = useTranslation();
  return (
    <HomeSection testId="owner-branches" title={t('home.owner.branches_title')} icon={<Building2 size={18} className="text-brand" aria-hidden="true" />}>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-content-muted">
              <th scope="col" className="text-start font-bold py-2">{t('home.owner.branch')}</th>
              {money && <th scope="col" className="text-end font-bold py-2 ps-3">{t('home.owner.branch_sales')}</th>}
              {orders && <th scope="col" className="text-end font-bold py-2 ps-3">{t('home.owner.branch_late')}</th>}
              {orders && <th scope="col" className="text-end font-bold py-2 ps-3">{t('home.owner.branch_on_time')}</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const rate = onTimeRate(r);
              return (
                <tr key={r.id} className="border-t border-border">
                  <th scope="row" className="text-start font-black text-content py-2">{r.name}</th>
                  {money && <td className="text-end font-black py-2 ps-3"><PriceDisplay amount={r.netSales ?? 0} /></td>}
                  {orders && <td className={cn('text-end font-black py-2 ps-3 tabular-nums', r.late > 0 ? 'text-danger' : 'text-content')}>{r.late}</td>}
                  {orders && <td className="text-end font-black py-2 ps-3 tabular-nums" dir="ltr">{rate === null ? '—' : `${rate}%`}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </HomeSection>
  );
}
