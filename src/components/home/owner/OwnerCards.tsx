import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { AlarmClock, Building2, Percent, TrendingUp, Wallet } from 'lucide-react';
import { OrdersListDialog } from '../cards/OrdersListDialog';
import { PriceDisplay } from '../../PriceDisplay';
import { ReadingKpi } from '../../readings/ReadingKpi';
import { ReadingCard } from '../../readings/ReadingCard';
import { ReadingTable } from '../../readings/ReadingTable';
import { ReadingBadge } from '../../readings/ReadingBadge';
import { ReadingNumber } from '../../readings/ReadingNumber';
import type { HomeOrder } from '../../../utils/homeReadings';
import { marginReading, type ProfitAndLoss } from '../../reports/profitLoss';
import { onTimeRate, type BranchRow, type TodayVsLastWeek } from './ownerReadings';

/**
 * The owner's cards (seen-role-readings-gaps-task.md, Q1): each a number from
 * the reports' own functions. The four numbers are number cards, the
 * branches a table (seen-readings-design-task.md).
 */

/** 1. Net sales today, against the same day last week up to this hour. */
export function TodayVsLastWeekCard({ reading }: { reading: TodayVsLastWeek }) {
  const { t } = useTranslation();
  return (
    <ReadingKpi testId="owner-today-vs-last-week" title={t('home.owner.net_today')} icon={<TrendingUp aria-hidden="true" />}
      value={<PriceDisplay amount={reading.today.netSales} />} delta={reading.change} deltaTestId="owner-change"
      // One line (seen-full-live-test-2026-12-13-task.md, ت18): the week before up to this hour, or «ما فيه مقارنة».
      detail={reading.change === null ? t('home.owner.no_comparison') : <>{t('home.owner.vs_last_week')} <PriceDisplay amount={reading.lastWeek.netSales} /></>} />
  );
}

const MAIN_METHODS = ['cash', 'network', 'bank_transfer'];

/** 2. Money in today: the total, then cash, network and transfer always, and any other method that has money. */
export function CollectedTodayCard({ collected }: { collected: Record<string, number> }) {
  const { t } = useTranslation();
  const others = Object.keys(collected).filter((m) => !MAIN_METHODS.includes(m) && (collected[m] || 0) !== 0);
  const total = Object.values(collected).reduce((s, v) => s + (Number(v) || 0), 0);
  return (
    <ReadingKpi testId="owner-collected-today" title={t('home.owner.collected_today')} icon={<Wallet aria-hidden="true" />}
      value={<PriceDisplay amount={total} />}
      detail={<span className="flex flex-wrap gap-x-2">{[...MAIN_METHODS, ...others].map((m, i) => (
        <span key={m} className="whitespace-nowrap">{i > 0 && <span aria-hidden="true" className="me-2">·</span>}{t(`common.payment_methods.${m}`, m)} <PriceDisplay amount={collected[m] || 0} /></span>
      ))}</span>} />
  );
}

/** 4. Late orders: how many, what they still owe; the list opens on a tap. Late is red (Q3). */
export function LateOrdersCard({ late }: { late: { count: number; remaining: number; orders: HomeOrder[] } }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <ReadingKpi testId="owner-late" title={t('home.owner.late_title')} icon={<AlarmClock aria-hidden="true" />} tone="danger"
        value={late.count === 0 ? '0' : t('home.owner.late_count', { count: late.count })}
        onClick={late.count ? () => setOpen(true) : undefined}
        detail={late.count === 0 ? t('home.nothing_late') : (
          <>{t('home.owner.late_remaining')} <PriceDisplay amount={late.remaining} /> · <span className="text-brand underline">{t('home.open_list')}</span></>
        )} />
      {open && <OrdersListDialog title={t('home.owner.late_title')} orders={late.orders} onClose={() => setOpen(false)} />}
    </>
  );
}

/** 6. The month's estimated margin: the reports' «الأرباح والخسائر» for the month so far. */
export function ProfitMarginCard({ pl }: { pl: ProfitAndLoss }) {
  const { t } = useTranslation();
  // seen-full-live-test-2026-12-13-task.md, م2: no cost recorded, no figure (it read 100%); a cost for part of the sales, how much.
  const reading = marginReading(pl);
  const figure = reading !== 'none' && reading !== 'no_cost';
  return (
    <ReadingKpi testId="owner-profit-margin" title={t('home.owner.profit_title')} icon={<Percent aria-hidden="true" />}
      value={figure ? <ReadingNumber>{`${pl.netMargin.toFixed(1)}%`}</ReadingNumber> : '—'}
      detail={reading === 'none' ? t('home.owner.no_sales_month') : reading === 'no_cost' ? (
        <>
          <span className="block">{t('home.owner.profit_no_cost')}</span>
          <Link to="/suppliers" className="inline-flex min-h-6 items-center font-bold text-primary underline">{t('home.owner.profit_add_costs')}</Link>
        </>
      ) : (
        <>
          <span className="block">{t('home.owner.net_profit')} <PriceDisplay amount={pl.netProfit} /></span>
          <span className="block">{t('home.owner.net_sales_ex_vat')} <PriceDisplay amount={pl.netSalesExclVat} /></span>
          <span className="block">{reading === 'partial' ? t('home.owner.profit_partial_cost', { n: Math.round(pl.costCoverage ?? 0) }) : t('home.owner.profit_note')}</span>
        </>
      )} />
  );
}

/** 7. The branches side by side (only with more than one). */
export function BranchComparisonCard({ rows, money, orders }: { rows: BranchRow[]; money: boolean; orders: boolean }) {
  const { t } = useTranslation();
  return (
    <ReadingCard testId="owner-branches" title={t('home.owner.branches_title')} icon={<Building2 aria-hidden="true" />} className="main-900:col-span-2">
      <ReadingTable caption={t('home.owner.branches_title')}
        columns={[
          { key: 'name', label: t('home.owner.branch') },
          ...(money ? [{ key: 'sales', label: t('home.owner.branch_sales'), numeric: true }] : []),
          ...(orders ? [{ key: 'late', label: t('home.owner.branch_late'), numeric: true }, { key: 'rate', label: t('home.owner.branch_on_time'), numeric: true }] : []),
        ]}
        rows={rows.map((r) => {
          const rate = onTimeRate(r);
          return {
            key: r.id,
            cells: {
              name: r.name,
              sales: <PriceDisplay amount={r.netSales ?? 0} />,
              late: r.late > 0 ? <ReadingBadge tone="danger">{r.late}</ReadingBadge> : <ReadingNumber>0</ReadingNumber>,
              rate: <ReadingNumber>{rate === null ? '—' : `${rate}%`}</ReadingNumber>,
            },
          };
        })} />
    </ReadingCard>
  );
}
