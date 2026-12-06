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
import { StatGrid } from '../ui/StatGrid';
import { StatCard } from '../ui/StatCard';
import { PriceDisplay } from '../PriceDisplay';
import { periodOf, usePeriodReadings } from './usePeriodReadings';
import type { RawMoneyReadings } from '../home/moneyReadings';

const ICON = 'flex h-12 w-12 items-center justify-center rounded-[12px]';
const Icon = ({ children, tone }: { children: React.ReactNode; tone: string }) => <span aria-hidden="true" className={`${ICON} ${tone}`}>{children}</span>;
const Line = ({ children }: { children: React.ReactNode }) => <span className="block text-sm font-bold text-content-muted">{children}</span>;

export function PeriodReadings({ dateRange, filtered }: { dateRange: { start: string; end: string }; filtered: boolean }) {
  const { t } = useTranslation();
  const { from, to } = periodOf(dateRange.start, dateRange.end);
  const q = usePeriodReadings(from, to);
  if (q.isError) return <p className="text-sm font-bold text-danger" role="alert">{t('reports.period.load_failed')}</p>;
  const r = q.data as RawMoneyReadings | undefined;
  if (!r) return <p className="text-sm text-content-muted">{t('home.loading')}</p>;

  const s = r.sales;
  const pct = r.on_time.delivered > 0 ? Math.round((r.on_time.on_time / r.on_time.delivered) * 100) : null;
  return (
    <section aria-labelledby="period-readings-title" className="space-y-3">
      <h2 id="period-readings-title" className="text-lg font-black text-content">{t('reports.period.title')}</h2>
      {filtered && <p className="text-sm text-content-muted">{t('reports.period.filters_note')}</p>}
      <StatGrid id="reports-period-grid">
        {s.net !== null && (
          <StatCard id="period-net-sales" label={t('reports.period.net_sales')}
            icon={<Icon tone="bg-brand/10 text-brand"><TrendingUp size={24} /></Icon>}
            value={<PriceDisplay amount={Number(s.net)} />}
            footer={<Line>{t('reports.period.before_tax')} <PriceDisplay amount={Number(s.net_ex_tax)} /></Line>} />
        )}
        {r.collected && (
          <StatCard id="period-collected" label={t('reports.period.collected')}
            icon={<Icon tone="bg-success/10 text-success"><Wallet size={24} /></Icon>}
            value={<PriceDisplay amount={Number(r.collected.total)} />} />
        )}
        <StatCard id="period-orders" label={t('reports.period.orders')}
          icon={<Icon tone="bg-warning/10 text-warning"><ShoppingBag size={24} /></Icon>}
          value={String(s.orders)}
          footer={s.avg_order !== null ? <Line>{t('reports.period.avg_order')} <PriceDisplay amount={Number(s.avg_order)} /></Line> : undefined} />
        {r.receivables && (
          <StatCard id="period-receivables" label={t('reports.period.receivables')}
            icon={<Icon tone="bg-danger/10 text-danger"><Banknote size={24} /></Icon>}
            value={<PriceDisplay amount={Number(r.receivables.total)} />}
            footer={<Line>{t('reports.period.over_60')} <PriceDisplay amount={Number(r.receivables.d61_plus)} /></Line>} />
        )}
        <StatCard id="period-on-time" label={t('reports.period.on_time')}
          icon={<Icon tone="bg-success/10 text-success"><CalendarCheck size={24} /></Icon>}
          value={pct === null ? '—' : `${pct}%`}
          footer={<Line>{t('reports.period.on_time_of', { on: r.on_time.on_time, n: r.on_time.delivered })}</Line>} />
        <StatCard id="period-turnaround" label={t('reports.period.turnaround')}
          icon={<Icon tone="bg-brand/10 text-brand"><Clock size={24} /></Icon>}
          value={r.turnaround_days === null ? '—' : t('reports.days_value', { n: r.turnaround_days })} />
        {r.discounts && (
          <StatCard id="period-discounts" label={t('reports.period.discounts')}
            icon={<Icon tone="bg-warning/10 text-warning"><Percent size={24} /></Icon>}
            value={<PriceDisplay amount={Number(r.discounts.manual) + Number(r.discounts.offers)} />}
            footer={<Line>{t('reports.period.manual')} <PriceDisplay amount={Number(r.discounts.manual)} /> {t('reports.period.offers')} <PriceDisplay amount={Number(r.discounts.offers)} /></Line>} />
        )}
        <StatCard id="period-returning" label={t('reports.period.returning')}
          icon={<Icon tone="bg-brand/10 text-brand"><Repeat size={24} /></Icon>}
          value={String(r.customers.returning)}
          footer={<Line>{t('reports.period.returning_of', { n: r.customers.total })}</Line>} />
      </StatGrid>
    </section>
  );
}
