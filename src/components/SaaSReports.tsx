import React from 'react';
import { TrendingUp, Users, RefreshCw, CalendarRange } from 'lucide-react';
import { RiyalIcon } from './ui/seenIconComponents';
import { PriceDisplay } from './PriceDisplay';
import { XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar } from 'recharts';
import type { TooltipValueType } from 'recharts';
import { useTranslation } from 'react-i18next';
import { isRtlLang, localeOf } from '../lib/direction';
import { growthPercent, revenueByMonth } from '../lib/saasRevenue';
import { useRevenueReport } from './superadmin/adminData';

/**
 * «التقارير المالية» (/admin/reports). seen-superadmin-audit-2026-12-10-task.md,
 * phase 1: the same report as the dashboard (get_saas_revenue_report, one
 * shared query), so MRR, ARR and the average per shop are the same numbers on
 * both pages; nothing is worked out here from today's plan prices. No payment
 * yet: a sentence, not an empty chart (phase 3 item 6).
 */
export default function SaaSReports() {
  const { t, i18n } = useTranslation();
  const isRtl = isRtlLang(i18n.language);
  const { data: report, isLoading, isFetching, refetch, isError } = useRevenueReport();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-96">
        <RefreshCw className="animate-spin text-brand w-12 h-12" />
      </div>
    );
  }

  const months = report ? revenueByMonth(report.monthly, new Date(), localeOf(i18n.language)) : [];
  const [prev, last] = months.slice(-2);
  const trend = prev && last ? growthPercent(last.revenue, prev.revenue) : null;
  const anyPayment = months.some((m) => m.revenue > 0) || (report?.totalRevenue ?? 0) > 0;

  // Bug report (sprint 2 reports engine, 2026-11-17): no renewal rate -- nothing in the schema backs one.
  const stats: { label: string; value: React.ReactNode; trend: number | null; icon: React.ComponentType<{ size?: number; className?: string }>; color: string; bg: string }[] = [
    { label: t('saas.total_revenue_platform_sales'), value: <PriceDisplay amount={report?.totalRevenue ?? 0} />, trend, icon: RiyalIcon, color: 'text-success', bg: 'bg-success/10' },
    { label: t('saas.console.kpi.mrr'), value: <PriceDisplay amount={report?.mrr ?? 0} />, trend: null, icon: TrendingUp, color: 'text-brand', bg: 'bg-brand/10' },
    { label: t('saas.console.kpi.arr'), value: <PriceDisplay amount={report?.arr ?? 0} />, trend: null, icon: CalendarRange, color: 'text-warning', bg: 'bg-warning/10' },
    { label: t('saas.console.kpi.arpu'), value: <PriceDisplay amount={report?.arpu ?? 0} />, trend: null, icon: Users, color: 'text-info', bg: 'bg-info/10' },
  ];

  return (
    <div className="space-y-8 font-sans" dir={isRtl ? 'rtl' : 'ltr'}>
      <div className="flex flex-col main-720:flex-row justify-between items-start main-720:items-center gap-4">
        <div>
          <h2 className="text-3xl font-black text-content">{t('saas.financial_reports_title')}</h2>
          <p className="text-content-muted font-bold mt-1">{t('saas.console.kpi.mrr_note')}</p>
        </div>
        <button type="button" onClick={() => void refetch()}
          className="px-6 min-h-11 bg-brand text-white rounded-xl font-bold text-sm shadow-lg shadow-brand/20 flex items-center gap-2 hover:bg-brand/90 transition-all cursor-pointer">
          <RefreshCw size={16} className={isFetching ? 'animate-spin' : ''} />
          {t('saas.refresh_data')}
        </button>
      </div>

      {isError && <p role="alert" className="rounded-xl bg-[var(--seen-danger-bg)] text-danger font-bold p-4">{t('saas.console.report_failed')}</p>}

      <div className="grid grid-cols-1 main-640:grid-cols-2 main-1024:grid-cols-4 gap-6">
        {stats.map((stat) => (
          <div key={stat.label} className="bg-surface p-6 rounded-2xl border border-border shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div className={`${stat.bg} ${stat.color} p-3 rounded-2xl`}>
                <stat.icon size={24} />
              </div>
              {stat.trend !== null && (
                <span className={`text-sm font-bold ${stat.trend >= 0 ? 'text-success' : 'text-danger'}`}>
                  <bdi dir="ltr">{stat.trend >= 0 ? '+' : ''}{stat.trend}%</bdi>
                </span>
              )}
            </div>
            <p className="text-content-muted text-sm font-black">{stat.label}</p>
            <h3 className="text-2xl font-black text-content mt-1">{stat.value}</h3>
          </div>
        ))}
      </div>

      <div className="bg-surface p-6 main-640:p-8 rounded-2xl border border-border shadow-sm" data-reports-chart="">
        <h3 className="text-xl font-black text-content">{t('saas.console.revenue_by_month')}</h3>
        <p className="text-sm font-bold text-content-muted mt-1 mb-6">{t('saas.console.revenue_by_month_note')}</p>
        {anyPayment ? (
          <div className="h-96">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={months}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: 'var(--content-muted)', fontSize: 14, fontWeight: 600 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: 'var(--content-muted)', fontSize: 14, fontWeight: 600 }} />
                <Tooltip
                  cursor={{ fill: 'var(--surface-muted)' }}
                  contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                  formatter={(value?: TooltipValueType) => [<PriceDisplay key="v" amount={Number(value) || 0} />, '']}
                />
                <Bar dataKey="revenue" fill="var(--brand)" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p data-reports-empty="" className="py-16 text-center text-content-muted font-bold">{t('saas.console.no_payments')}</p>
        )}
      </div>
    </div>
  );
}
