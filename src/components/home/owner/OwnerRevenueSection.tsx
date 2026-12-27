import React, { lazy, Suspense, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { TrendingUp } from 'lucide-react';
import { Icon } from '../../ui/Icon';
import { supabase } from '../../../lib/supabase/client';
import { cn } from '../../../lib/utils';
import { localeOf } from '../../../lib/direction';
import { AutoGrid } from '../../ui/AutoGrid';
import { PriceDisplay } from '../../PriceDisplay';
import { buildDashboardPlan, figuresFrom, planRanges, type ChartLabel, type DashboardStatsResult } from '../../dashboard/dashboardStats';

// recharts (~340KB) loads with the chart only, after the page has drawn.
const RevenueChart = lazy(() => import('../../dashboard/RevenueChart'));
/**
 * The chart's box keeps its own height (seen-full-live-test-2026-12-13-task.md, ت17): it was `flex-1` too, in a column
 * with no spare height, so its basis was 0 and it measured 0px -- the chart drew nothing under the four figures.
 */
export const REVENUE_CHART_BOX = 'h-72 main-640:h-80 relative shrink-0';

/** Maps the internal 4-hour bucket code to its translation key. */
const INTERVAL_LABEL_KEYS: Record<string, string> = {
  '12 AM - 4 AM': 'dashboard.chart.interval_12am_4am',
  '4 AM - 8 AM': 'dashboard.chart.interval_4am_8am',
  '8 AM - 12 PM': 'dashboard.chart.interval_8am_12pm',
  '12 PM - 4 PM': 'dashboard.chart.interval_12pm_4pm',
  '4 PM - 8 PM': 'dashboard.chart.interval_4pm_8pm',
  '8 PM - 12 AM': 'dashboard.chart.interval_8pm_12am',
};

const num = (v: unknown) => Number(v) || 0;
/** numeric columns arrive as numbers, but make sure. */
function normalizeStatsResult(d: any): DashboardStatsResult {
  return {
    ranges: (d.ranges || []).map((r: any) => ({ orders: num(r.orders), paid: num(r.paid), pending: num(r.pending), customers: num(r.customers) })),
    filtered: {
      orders: num(d.filtered?.orders), paid: num(d.filtered?.paid), remaining: num(d.filtered?.remaining),
      pending: num(d.filtered?.pending), customers: num(d.filtered?.customers),
      completion_hours: num(d.filtered?.completion_hours), completion_count: num(d.filtered?.completion_count),
      active_customers: num(d.filtered?.active_customers), customers_with_orders: num(d.filtered?.customers_with_orders),
      repeat_customers: num(d.filtered?.repeat_customers), status_counts: d.filtered?.status_counts || {},
    },
    totals: { orders: num(d.totals?.orders), in_progress: num(d.totals?.in_progress), measurements_taken: num(d.totals?.measurements_taken), ready: num(d.totals?.ready) },
    low_stock: num(d.low_stock),
    customers_total: num(d.customers_total),
  };
}

/**
 * The owner's revenue chart, below every card (seen-role-readings-gaps-task.md,
 * Q1 card 8): moved from DashboardOwner.tsx -- the last 7 or 30 days of money
 * in and orders, from get_dashboard_stats, as before.
 */
export function OwnerRevenueSection({ tenantId }: { tenantId: string }) {
  const { t, i18n } = useTranslation();
  const [mode, setMode] = useState<'both' | 'revenue' | 'orders'>('both');
  const [range, setRange] = useState(7);
  const isRtl = i18n.language !== 'en';

  const stats = useQuery({
    queryKey: ['home_revenue_chart', tenantId, range],
    enabled: !!tenantId,
    staleTime: 30_000,
    queryFn: async () => {
      const plan = buildDashboardPlan({ timeframe: 'all', revenueRange: range });
      const { data, error } = await supabase.rpc('get_dashboard_stats' as any, {
        p_tenant_id: tenantId, p_branch_id: null, p_ranges: planRanges(plan), p_filter: plan.filter, p_active_since: plan.activeSince,
      });
      if (error) throw error;
      return figuresFrom(plan, normalizeStatsResult(data)).chart;
    },
  });

  const chartData = useMemo(() => {
    const locale = localeOf(i18n.language);
    const label = (l: ChartLabel): string => {
      switch (l.kind) {
        case 'interval': return t(INTERVAL_LABEL_KEYS[l.key]);
        case 'weekday': return new Date(l.date).toLocaleDateString(locale, { weekday: 'short' });
        case 'dayMonth': return new Date(l.date).toLocaleDateString(locale, { day: 'numeric', month: 'short' });
        case 'week': return t('dashboard.chart.week_n', { n: l.n });
        case 'month': return new Date(l.date).toLocaleDateString(locale, { month: 'short' });
        case 'monthYear': return new Date(l.date).toLocaleDateString(locale, { month: 'short', year: '2-digit' });
      }
    };
    return (stats.data || []).map((c) => ({ date: label(c.label), revenue: c.revenue, ordersCount: c.ordersCount }));
  }, [stats.data, i18n.language, t]);

  const totalRevenue = chartData.reduce((s, c) => s + (Number(c.revenue) || 0), 0);
  const totalOrders = chartData.reduce((s, c) => s + (Number(c.ordersCount) || 0), 0);
  const avgDaily = chartData.length > 0 ? Math.round(totalRevenue / chartData.length) : 0;
  const peak = chartData.length > 0 ? chartData.reduce((m, d) => (d.revenue > (m?.revenue || 0) ? d : m), chartData[0]) : { revenue: 0, date: '-' };
  const empty = chartData.length === 0 || chartData.every((d) => d.revenue === 0 && d.ordersCount === 0);

  const pill = (active: boolean, tone = 'text-brand') => cn('min-w-12 min-h-9 justify-center px-3 py-1.5 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer', active ? `bg-surface ${tone} shadow-sm font-black` : 'text-content-muted hover:text-content');
  return (
    <section data-testid="owner-revenue-chart" className="bg-surface rounded-2xl border border-border shadow-sm p-4 main-640:p-6 main-720:p-8 flex flex-col">
      <div className="flex flex-col main-640:flex-row main-640:items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-2.5">
          <div className="p-2.5 bg-brand/10 text-brand rounded-2xl shrink-0"><TrendingUp size={20} /></div>
          <div>
            <h3 className="text-lg main-640:text-xl font-black text-content">{t('dashboard.revenue_analysis', 'مخطط تحليل الإيرادات')}</h3>
            <p className="text-sm text-content-muted font-medium mt-0.5">{t('dashboard.revenue_analysis_desc', 'مقارنة تفصيلية للأداء المالي وعدد الطلبات خلال الفترة')}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 main-640:gap-3 shrink-0">
          <div className="bg-surface-muted p-1 rounded-2xl flex items-center border border-border text-sm font-bold">
            <button type="button" onClick={() => setMode('both')} className={pill(mode === 'both')}><span>{t('dashboard.chart_both', 'الكل')}</span></button>
            <button type="button" onClick={() => setMode('revenue')} className={pill(mode === 'revenue')}><span className="w-2 h-2 rounded-full bg-brand" /><span>{t('dashboard.revenue', 'المبيعات')}</span></button>
            <button type="button" onClick={() => setMode('orders')} className={pill(mode === 'orders', 'text-info')}><span className="w-2 h-2 rounded-full bg-info" /><span>{t('dashboard.orders', 'الطلبات')}</span></button>
          </div>
          <div className="bg-surface-muted p-1 rounded-2xl flex items-center border border-border text-sm font-bold">
            {[7, 30].map((d) => (
              <button key={d} type="button" onClick={() => setRange(d)}
                className={cn('min-h-9 px-3 py-1.5 rounded-xl transition-all cursor-pointer', range === d ? 'bg-brand text-white shadow-sm font-black' : 'text-content-muted hover:text-content')}>
                {d} {d === 7 ? t('common.days', 'أيام') : t('common.day', 'يوم')}
              </button>
            ))}
          </div>
        </div>
      </div>

      <AutoGrid min={150} maxColumns={4} className="mb-6" style={{ ['--auto-grid-gap' as string]: '0.75rem' }}>
        <div className="bg-surface-muted/60 border border-border/80 rounded-2xl p-3 flex flex-col justify-between">
          <span className="text-sm font-bold text-content-muted">{t('dashboard.total_in_period', 'إجمالي الفترة')}</span>
          <span className="text-sm main-640:text-base main-720:text-lg font-black text-brand mt-1 truncate"><PriceDisplay amount={totalRevenue} /></span>
        </div>
        <div className="bg-surface-muted/60 border border-border/80 rounded-2xl p-3 flex flex-col justify-between">
          <span className="text-sm font-bold text-content-muted">{t('dashboard.daily_avg', 'المتوسط اليومي')}</span>
          <span className="text-sm main-640:text-base main-720:text-lg font-black text-content mt-1 truncate"><PriceDisplay amount={avgDaily} /></span>
        </div>
        <div className="bg-surface-muted/60 border border-border/80 rounded-2xl p-3 flex flex-col justify-between">
          <span className="text-sm font-bold text-content-muted">{t('dashboard.peak_day', 'أعلى يوم مبيعات')}</span>
          <div className="mt-1 flex min-w-0 flex-wrap items-baseline gap-x-1">
            <span className="text-sm main-640:text-base main-720:text-lg font-black text-success"><PriceDisplay amount={peak?.revenue || 0} /></span>
            {peak?.date && peak.revenue > 0 && <span className="text-sm font-bold text-content-muted">({peak.date})</span>}
          </div>
        </div>
        <div className="bg-surface-muted/60 border border-border/80 rounded-2xl p-3 flex flex-col justify-between">
          <span className="text-sm font-bold text-content-muted">{t('dashboard.period_orders', 'الطلبات الإجمالية')}</span>
          <span className="text-sm main-640:text-base main-720:text-lg font-black text-info mt-1 truncate">
            {totalOrders.toLocaleString(localeOf(i18n.language))} <span className="text-sm font-bold text-content-muted">{t('common.order', 'طلب')}</span>
          </span>
        </div>
      </AutoGrid>

      <div className={REVENUE_CHART_BOX}>
        {empty && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-surface/90 backdrop-blur-md z-10 p-6 rounded-3xl text-center border border-border/50">
            <div className="p-4 bg-brand/10 text-brand rounded-full mb-3 border border-brand/20 shadow-sm mx-auto"><Icon name="seen-riyal" size={28} /></div>
            <h4 className="text-base font-black text-content mb-1">{t('dashboard.no_revenue_analytics_yet', 'لا توجد تحليلات مالية بعد')}</h4>
            <p className="text-sm text-content-muted font-medium max-w-sm mx-auto">{t('dashboard.no_revenue_analytics_yet_desc', 'بمجرد تسجيل مبيعات أو فواتير مدفوعة، ستظهر البيانات التحليلية والرسوم البيانية هنا.')}</p>
          </div>
        )}
        <Suspense fallback={null}>
          <RevenueChart chartData={chartData} chartViewMode={mode} isRtl={isRtl} maxRevenueDay={peak} totalPeriodRevenue={totalRevenue} avgDailyRevenue={avgDaily} t={t} />
        </Suspense>
      </div>
    </section>
  );
}
