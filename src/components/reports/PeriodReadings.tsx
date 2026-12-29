/**
 * «قراءات الفترة» (seen-reports-by-role-study.md, phase 5d, ف11): the
 * reports page's headline numbers, as the database counts them for the
 * period and the branch (public.report_money_readings -- the same
 * definitions as the home pages and Z). The money only for whoever may see
 * it (the database leaves it out). The employee, payment and search
 * filters work on the lists below; when one is on, a line says so.
 */
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Banknote, CalendarCheck, Clock, Percent, Repeat, ShoppingBag, TrendingUp, Wallet } from 'lucide-react';
import { ReadingGrid } from '../readings/ReadingGrid';
import { ReadingKpi } from '../readings/ReadingKpi';
import { ReadingSkeleton } from '../readings/ReadingSkeleton';
import { ReadingNumber } from '../readings/ReadingNumber';
import { PriceDisplay } from '../PriceDisplay';
import { periodOf, usePeriodReadings } from './usePeriodReadings';
import type { RawMoneyReadings } from '../home/moneyReadings';


/** orderWork: the shop makes things to order (a ready-made shop does not -- no on-time or turnaround reading). */
export function PeriodReadings({ dateRange, filtered, orderWork = true }: { dateRange: { start: string; end: string }; filtered: boolean; orderWork?: boolean }) {
  const { t } = useTranslation();
  const { from, to } = periodOf(dateRange.start, dateRange.end);
  const q = usePeriodReadings(from, to);
  if (q.isError) return <p className="text-sm font-bold text-danger" role="alert">{t('reports.period.load_failed')}</p>;
  const r = q.data as RawMoneyReadings | undefined;
  if (!r) return <ReadingGrid kind="kpis"><ReadingSkeleton kind="kpi" /><ReadingSkeleton kind="kpi" /><ReadingSkeleton kind="kpi" /><ReadingSkeleton kind="kpi" /></ReadingGrid>;

  const s = r.sales;
  const pct = r.on_time.delivered > 0 ? Math.round((r.on_time.on_time / r.on_time.delivered) * 100) : null;
  // Number cards (seen-readings-design-task.md, phase 2): four a row from 1024, two under.
  return (
    <section aria-labelledby="period-readings-title" className="space-y-3">
      <h2 id="period-readings-title" className="text-lg font-black text-content">{t('reports.period.title')}</h2>
      {filtered && <p className="text-sm text-content-muted">{t('reports.period.filters_note')}</p>}
      <ReadingGrid kind="kpis" id="reports-period-grid">
        {s.net !== null && (
          <ReadingKpi id="period-net-sales" title={t('reports.period.net_sales')} icon={<TrendingUp aria-hidden="true" />}
            value={<PriceDisplay amount={Number(s.net)} />}
            detail={<>{t('reports.period.before_tax')} <PriceDisplay amount={Number(s.net_ex_tax)} /></>} />
        )}
        {r.collected && (
          <ReadingKpi id="period-collected" title={t('reports.period.collected')} icon={<Wallet aria-hidden="true" />} tone="success"
            value={<PriceDisplay amount={Number(r.collected.total)} />} />
        )}
        <ReadingKpi id="period-orders" title={t('reports.period.orders')} icon={<ShoppingBag aria-hidden="true" />}
          value={<ReadingNumber>{String(s.orders)}</ReadingNumber>}
          detail={s.avg_order !== null ? <>{t('reports.period.avg_order')} <PriceDisplay amount={Number(s.avg_order)} /></> : undefined} />
        {r.receivables && (
          <ReadingKpi id="period-receivables" title={t('reports.period.receivables')} icon={<Banknote aria-hidden="true" />} tone="warning"
            value={<PriceDisplay amount={Number(r.receivables.total)} />}
            detail={<span className={Number(r.receivables.d61_plus) > 0 ? 'text-danger' : undefined}>{t('reports.period.over_60')} <PriceDisplay amount={Number(r.receivables.d61_plus)} /></span>} />
        )}
        {orderWork && (
          <ReadingKpi id="period-on-time" title={t('reports.period.on_time')} icon={<CalendarCheck aria-hidden="true" />} tone="success"
            value={<ReadingNumber>{pct === null ? '—' : `${pct}%`}</ReadingNumber>}
            detail={t('reports.period.on_time_of', { on: r.on_time.on_time, n: r.on_time.delivered, count: r.on_time.delivered })} />
        )}
        {orderWork && (
          <ReadingKpi id="period-turnaround" title={t('reports.period.turnaround')} icon={<Clock aria-hidden="true" />}
            value={r.turnaround_days === null ? '—' : t('reports.days_value', { n: r.turnaround_days })} />
        )}
        {r.discounts && (
          <ReadingKpi id="period-discounts" title={t('reports.period.discounts')} icon={<Percent aria-hidden="true" />}
            value={<PriceDisplay amount={Number(r.discounts.manual) + Number(r.discounts.offers)} />}
            detail={<>{t('reports.period.manual')} <PriceDisplay amount={Number(r.discounts.manual)} /> · {t('reports.period.offers')} <PriceDisplay amount={Number(r.discounts.offers)} /></>} />
        )}
        <ReadingKpi id="period-returning" title={t('reports.period.returning')} icon={<Repeat aria-hidden="true" />}
          value={<ReadingNumber>{String(r.customers.returning)}</ReadingNumber>}
          detail={t('reports.period.returning_of', { n: r.customers.total, count: r.customers.total })} />
      </ReadingGrid>
    </section>
  );
}
