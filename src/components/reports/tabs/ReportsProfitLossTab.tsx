import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import type { TooltipValueType } from 'recharts';
import { AlertTriangle, BarChart3, Coins, Package, Receipt, TrendingUp, Wallet } from 'lucide-react';
import { PriceDisplay } from '../../PriceDisplay';
import { ReadingCard } from '../../readings/ReadingCard';
import { ReadingGrid } from '../../readings/ReadingGrid';
import { ReadingKpi } from '../../readings/ReadingKpi';
import { COLORS } from '../reportColors';
import type { TFunction } from 'i18next';
import { marginReading } from '../profitLoss';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/Reports.tsx. */
interface ReportsProfitLossTabProps {
  t: TFunction<"translation", undefined>;
  profitLossStats: { netSalesExclVat: number; cogs: number; grossProfit: number; grossMargin: number; operatingExpenses: number; netProfit: number; netMargin: number; costCoverage?: number | null; chartData: { name: string; value: number; }[]; };
}

export default function ReportsProfitLossTab({ t, profitLossStats }: ReportsProfitLossTabProps) {
  // seen-full-live-test-2026-12-13-task.md, م2: no cost recorded, no margin (it read 100%); a cost for part of the sales, how much.
  const reading = marginReading(profitLossStats);
  const margin = (n: number) => reading === 'no_cost' ? t('home.owner.profit_no_cost') : t('reports.pl_margin', { n: n.toFixed(1) });
  return (
    <div className="space-y-4 main-640:space-y-8">
      <div className="bg-[var(--seen-warning-bg)] border border-warning/15 text-warning rounded-2xl p-4 text-sm font-bold flex items-start gap-3">
        <AlertTriangle size={18} className="shrink-0 mt-0.5" />
        <span>{t('reports.pl_estimate_disclaimer')}</span>
        {reading === 'partial' && <span className="ms-auto shrink-0">{t('home.owner.profit_partial_cost', { n: Math.round(profitLossStats.costCoverage ?? 0) })}</span>}
      </div>

      <ReadingGrid kind="kpis" className="main-1280:grid-cols-5">
        <ReadingKpi title={t('reports.pl_net_sales_title')} icon={<TrendingUp aria-hidden="true" />} value={<PriceDisplay amount={profitLossStats.netSalesExclVat} />} detail={t('reports.pl_ex_vat')} />
        <ReadingKpi title={t('reports.pl_cogs')} icon={<Package aria-hidden="true" />} tone="warning" value={<PriceDisplay amount={profitLossStats.cogs} />} />
        <ReadingKpi title={t('reports.pl_gross_profit')} icon={<Coins aria-hidden="true" />} tone="success" value={<PriceDisplay amount={profitLossStats.grossProfit} />}
          detail={margin(profitLossStats.grossMargin)} />
        <ReadingKpi title={t('reports.pl_expenses')} icon={<Receipt aria-hidden="true" />} tone="danger" value={<PriceDisplay amount={profitLossStats.operatingExpenses} />} />
        <ReadingKpi title={t('reports.pl_net_profit')} icon={<Wallet aria-hidden="true" />} tone={profitLossStats.netProfit >= 0 ? 'success' : 'danger'}
          value={<PriceDisplay amount={profitLossStats.netProfit} />} detail={margin(profitLossStats.netMargin)} />
      </ReadingGrid>

      <ReadingCard title={t('reports.pl_breakdown_title')} icon={<BarChart3 aria-hidden="true" />}>
        <div className="h-64 main-640:h-80">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={profitLossStats.chartData}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="currentColor" className="text-border" />
              <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 14, fontWeight: 700, fill: 'currentColor' }} className="text-content-muted" />
              <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 14, fontWeight: 700, fill: 'currentColor' }} className="text-content-muted" />
              <Tooltip
                cursor={{ fill: 'var(--color-surface-muted)' }}
                contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)', fontWeight: 800, backgroundColor: 'var(--color-surface)', color: 'var(--color-content)', fontSize: 14 }}
                formatter={(value?: TooltipValueType) => <PriceDisplay amount={Number(value) || 0} />}
              />
              <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                {profitLossStats.chartData.map((_, index) => (
                  <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </ReadingCard>
    </div>
  );
}
