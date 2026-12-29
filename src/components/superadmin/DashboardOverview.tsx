import React from 'react';
import { useTranslation } from 'react-i18next';
import { Store, TrendingUp } from 'lucide-react';
import { Icon } from '../ui/Icon';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { StatCard } from '../ui/StatCard';
import { PriceDisplay } from '../PriceDisplay';
import { localeOf } from '../../lib/direction';
import { growthPercent, revenueByMonth, type RevenueReport } from '../../lib/saasRevenue';

/**
 * The dashboard's first tab (seen-superadmin-audit-2026-12-10-task.md, phase 1):
 * MRR, ARR and the paying shops are get_saas_revenue_report's; growth is this
 * month's MRR against last month's («—» with no last month); the chart is the
 * payments of each of the last 12 months. Test shops are in none of them.
 */
export interface DashboardOverviewProps {
  report: RevenueReport;
  /** Registered shops, paid and on a trial -- test shops left out. */
  counts: { shops: number; paid: number; trial: number };
  /** Shops on each plan (test shops left out). */
  planCounts: { id: string; name: string; count: number }[];
}

export default function DashboardOverview({ report, counts, planCounts }: DashboardOverviewProps) {
  const { t, i18n } = useTranslation();
  const growth = growthPercent(report.mrr, report.mrrPrev);
  const months = revenueByMonth(report.monthly, new Date(), localeOf(i18n.language));
  const anyPayment = months.some((m) => m.revenue > 0);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 main-640:grid-cols-2 main-1024:grid-cols-4 gap-4">
        <StatCard
          id="kpi-shops"
          label={t('saas.console.kpi.shops')}
          value={String(counts.shops)}
          icon={<Store size={22} className="text-brand" />}
          footer={t('saas.console.kpi.shops_note', { paid: counts.paid, trial: counts.trial })}
        />
        <div data-testid="kpi-mrr">
          <StatCard
            label={t('saas.console.kpi.mrr')}
            value={<PriceDisplay amount={report.mrr} />}
            icon={<TrendingUp size={22} className="text-success" />}
            badge={
              <span className={growth === null ? 'text-content-muted' : growth >= 0 ? 'text-success' : 'text-danger'}>
                {growth === null ? '—' : `${growth >= 0 ? '+' : ''}${growth}%`}
              </span>
            }
            footer={t('saas.console.kpi.mrr_note')}
          />
        </div>
        <StatCard
          id="kpi-arr"
          label={t('saas.console.kpi.arr')}
          value={<PriceDisplay amount={report.arr} />}
          icon={<Icon name="seen-riyal" size={22} className="text-warning" />}
          footer={t('saas.console.kpi.arr_note')}
        />
        <div data-testid="kpi-paying">
          <StatCard
            label={t('saas.console.kpi.paying')}
            value={String(report.payingShops)}
            icon={<Icon name="chart-line" size={22} className="text-info" />}
            footer={report.unpaidPaidPlan.length > 0
              ? <span className="text-danger">{t('saas.console.kpi.unpaid_note', { count: report.unpaidPaidPlan.length })}</span>
              : t('saas.console.kpi.paying_note')}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 main-1024:grid-cols-3 gap-6">
        <section className="main-1024:col-span-2 bg-surface p-5 main-640:p-6 rounded-2xl border border-border">
          <h3 className="text-lg font-black text-content">{t('saas.console.revenue_by_month')}</h3>
          <p className="text-content-muted font-bold text-sm mt-1">{t('saas.console.revenue_by_month_note')}</p>
          {anyPayment ? (
            <div className="h-[280px] w-full mt-4" data-revenue-chart>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={months}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                  <XAxis dataKey="label" axisLine={false} tickLine={false} interval={0} angle={0} tick={{ fill: 'var(--content-muted)', fontSize: 14, fontWeight: 700 }} />
                  <YAxis axisLine={false} tickLine={false} width={48} tick={{ fill: 'var(--content-muted)', fontSize: 14, fontWeight: 700 }} />
                  <Tooltip cursor={{ fill: 'var(--surface-muted)' }} formatter={(v) => [<PriceDisplay key="v" amount={Number(v) || 0} />, t('saas.console.payments')]} />
                  <Bar dataKey="revenue" fill="var(--brand)" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="mt-6 rounded-xl border border-dashed border-border p-8 text-center text-sm font-bold text-content-muted">{t('saas.console.no_payments')}</p>
          )}
        </section>

        <section className="bg-surface p-5 main-640:p-6 rounded-2xl border border-border">
          <h3 className="text-lg font-black text-content">{t('saas.plan_distribution')}</h3>
          <p className="text-content-muted font-bold text-sm mt-1">{t('saas.console.plan_distribution_note')}</p>
          <ul className="space-y-2 mt-4">
            {planCounts.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 p-3 bg-surface-muted rounded-xl">
                <span className="text-sm font-black text-content">{p.name}</span>
                <span className="text-sm font-black text-brand whitespace-nowrap">{t('saas.console.shops_count', { count: p.count })}</span>
              </li>
            ))}
            {planCounts.length === 0 && <li className="text-center text-sm text-content-muted font-bold py-4">{t('saas.no_subscription_data')}</li>}
          </ul>
        </section>
      </div>
    </div>
  );
}
