import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import type { TooltipValueType } from 'recharts';
import { AlertTriangle } from 'lucide-react';
import { PriceDisplay } from '../../PriceDisplay';
import { cn } from '../../../lib/utils';
import { COLORS } from '../reportColors';
import type { TFunction } from 'i18next';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/Reports.tsx. */
interface ReportsProfitLossTabProps {
  t: TFunction<"translation", undefined>;
  profitLossStats: { netSalesExclVat: number; cogs: number; grossProfit: number; grossMargin: number; operatingExpenses: number; netProfit: number; netMargin: number; chartData: { name: string; value: number; }[]; };
}

export default function ReportsProfitLossTab({ t, profitLossStats }: ReportsProfitLossTabProps) {
  return (
    <div className="space-y-4 main-640:space-y-8">
      <div className="bg-[var(--seen-warning-bg)] border border-warning/15 text-warning rounded-2xl p-4 text-sm font-bold flex items-start gap-3">
        <AlertTriangle size={18} className="shrink-0 mt-0.5" />
        <span>{t('reports.pl_estimate_disclaimer')}</span>
      </div>
    
      <div className="grid grid-cols-2 main-900:grid-cols-5 gap-3 main-640:gap-6">
        {[
          { label: t('reports.pl_net_sales'), value: profitLossStats.netSalesExclVat, color: 'text-brand', bg: 'bg-brand/10' },
          { label: t('reports.pl_cogs'), value: profitLossStats.cogs, color: 'text-warning', bg: 'bg-warning/10' },
          { label: t('reports.pl_gross_profit'), value: profitLossStats.grossProfit, color: 'text-success', bg: 'bg-success/10', sub: t('reports.pl_margin', { n: profitLossStats.grossMargin.toFixed(1) }) },
          { label: t('reports.pl_expenses'), value: profitLossStats.operatingExpenses, color: 'text-danger', bg: 'bg-danger/10' },
          { label: t('reports.pl_net_profit'), value: profitLossStats.netProfit, color: profitLossStats.netProfit >= 0 ? 'text-success' : 'text-danger', bg: profitLossStats.netProfit >= 0 ? 'bg-success/10' : 'bg-danger/10', sub: t('reports.pl_margin', { n: profitLossStats.netMargin.toFixed(1) }) },
        ].map((card, i) => (
          <div key={i} className="bg-surface p-3 main-640:p-6 rounded-2xl border border-border shadow-sm">
            <p className="text-sm font-black text-content-muted uppercase truncate">{card.label}</p>
            <h3 className={cn("text-sm main-640:text-xl font-black mt-1 main-640:mt-2 truncate", card.color)}><PriceDisplay amount={card.value} /></h3>
            {card.sub && <p className="text-sm text-content-muted mt-0.5 main-640:mt-1 font-bold">{card.sub}</p>}
          </div>
        ))}
      </div>
    
      <div className="bg-surface p-4 main-640:p-8 rounded-2xl border border-border shadow-sm">
        <h3 className="text-sm main-640:text-lg font-black text-content mb-6 main-640:mb-8">{t('reports.pl_breakdown_title')}</h3>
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
      </div>
    </div>
  );
}
