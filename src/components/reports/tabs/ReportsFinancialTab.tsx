import { XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell, AreaChart, Area } from 'recharts';
import type { TooltipValueType } from 'recharts';
import { PriceDisplay } from '../../PriceDisplay';
import { COLORS } from '../reportColors';
import { OverdueOrdersCard } from '../../dashboard/OverdueOrdersCard';
import type { TFunction } from 'i18next';
import type { Order } from '../../../types';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/Reports.tsx. */
interface ReportsFinancialTabProps {
  t: TFunction<"translation", undefined>;
  financialStats: { totalRevenue: number; totalSales: number; totalTax: number; netProfit: number; totalReturnsValue: number; paymentChartData: { name: string; value: unknown; }[]; trendChartData: unknown[]; };
  nonCancelledOrders: Order[];
}

export default function ReportsFinancialTab({ t, financialStats, nonCancelledOrders }: ReportsFinancialTabProps) {
  return (
    <div className="space-y-4 main-640:space-y-8">
    {/* The orders past their payment date, moved here from the owner's «الرئيسية» (seen-role-readings-gaps-task.md, Q2). */}
    <OverdueOrdersCard />
    <div className="grid grid-cols-1 main-900:grid-cols-2 gap-4 main-640:gap-8">
      {/* Revenue vs Sales Trend */}
      <div className="bg-surface p-4 main-640:p-8 rounded-2xl border border-border shadow-sm">
        <div className="flex justify-between items-center mb-6 main-640:mb-8">
          <h3 className="text-sm main-640:text-lg font-black text-content">{t('reports.revenue_vs_sales')}</h3>
          <div className="flex gap-2 main-640:gap-4 text-sm font-bold">
            <div className="flex items-center gap-1.5"><div className="w-2.5 h-2.5 main-640:w-3 main-640:h-3 bg-brand rounded-full" /><span>{t('common.sales')}</span></div>
            <div className="flex items-center gap-1.5"><div className="w-2.5 h-2.5 main-640:w-3 main-640:h-3 bg-success rounded-full" /><span>{t('reports.revenue')}</span></div>
          </div>
        </div>
        <div className="h-64 main-640:h-80">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={financialStats.trendChartData}>
              <defs>
                <linearGradient id="colorSales" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--brand)" stopOpacity={0.35}/>
                  <stop offset="100%" stopColor="var(--brand)" stopOpacity={0.0}/>
                </linearGradient>
                <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--success)" stopOpacity={0.4}/>
                  <stop offset="100%" stopColor="var(--success)" stopOpacity={0.0}/>
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="var(--border)" opacity={0.5} />
              <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fontSize: 14, fontWeight: 700, fill: 'var(--content-muted)' }} dy={6} />
              <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 14, fontWeight: 700, fill: 'var(--content-muted)' }} />
              <Tooltip 
                cursor={{ stroke: 'var(--brand)', strokeWidth: 1.5, strokeDasharray: '4 4', opacity: 0.5 }}
                content={({ active, payload, label }) => {
                  if (active && payload && payload.length) {
                    const salesVal = payload.find(p => p.dataKey === 'sales')?.value as number || 0;
                    const revVal = payload.find(p => p.dataKey === 'revenue')?.value as number || 0;
                    return (
                      <div className="bg-surface/95 backdrop-blur-md p-4 rounded-2xl shadow-2xl border border-border text-right min-w-[200px] animate-in fade-in zoom-in-95 duration-150">
                        <div className="text-sm font-black text-content pb-2 mb-2 border-b border-border/60">{label}</div>
                        <div className="space-y-2 text-sm font-bold">
                          <div className="flex items-center justify-between gap-4">
                            <span className="text-content-muted flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-brand" />{t('common.sales')}:</span>
                            <span className="font-black text-brand"><PriceDisplay amount={salesVal} /></span>
                          </div>
                          <div className="flex items-center justify-between gap-4">
                            <span className="text-content-muted flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-success" />{t('reports.revenue')}:</span>
                            <span className="font-black text-success"><PriceDisplay amount={revVal} /></span>
                          </div>
                        </div>
                      </div>
                    );
                  }
                  return null;
                }}
              />
              <Area type="monotone" dataKey="sales" stroke="var(--brand)" strokeWidth={3} fillOpacity={1} fill="url(#colorSales)" activeDot={{ r: 6, strokeWidth: 2, stroke: 'var(--surface)' }} />
              <Area type="monotone" dataKey="revenue" stroke="var(--success)" strokeWidth={3} fillOpacity={1} fill="url(#colorRevenue)" activeDot={{ r: 6, strokeWidth: 2, stroke: 'var(--surface)' }} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    
      {/* Payment Methods */}
      <div className="bg-surface p-4 main-640:p-8 rounded-2xl border border-border shadow-sm">
        <h3 className="text-sm main-640:text-lg font-black text-content mb-6 main-640:mb-8">{t('reports.sales_by_payment_method')}</h3>
        <div className="h-64 main-640:h-80">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={financialStats.paymentChartData}
                cx="50%"
                cy="50%"
                innerRadius={55}
                outerRadius={85}
                paddingAngle={6}
                dataKey="value"
                label={({ percent }) => `${Math.round((percent || 0) * 100)}%`}
                labelLine={false}
              >
                {financialStats.paymentChartData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip 
                contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)', fontWeight: 800, backgroundColor: 'var(--color-surface)', color: 'var(--color-content)', fontSize: 14 }}
                formatter={(value?: TooltipValueType) => <PriceDisplay amount={Number(value) || 0} />}
              />
              <Legend verticalAlign="bottom" height={36} iconType="circle" wrapperStyle={{ fontSize: 14, fontWeight: 700 }} />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>
    
      {/* Tax, Profit & Returns Cards */}
      <div className="main-900:col-span-2 grid grid-cols-2 main-720:grid-cols-4 gap-3 main-640:gap-6">
        <div className="bg-surface p-4 main-640:p-8 rounded-2xl border border-border shadow-sm">
          <p className="text-sm font-black text-content-muted uppercase">{t('reports.total_tax')}</p>
          <h3 className="text-base main-640:text-2xl font-black text-danger mt-1 main-640:mt-2"><PriceDisplay amount={financialStats.totalTax} /></h3>
          <p className="text-sm text-content-muted mt-0.5 main-640:mt-1 font-bold">{t('dashboard.admin.vat_15')}</p>
        </div>
        <div className="bg-surface p-4 main-640:p-8 rounded-2xl border border-border shadow-sm">
          <p className="text-sm font-black text-content-muted uppercase">{t('reports.net_profit')}</p>
          <h3 className="text-base main-640:text-2xl font-black text-success mt-1 main-640:mt-2"><PriceDisplay amount={financialStats.netProfit} /></h3>
          <p className="text-sm text-content-muted mt-0.5 main-640:mt-1 font-bold">{t('reports.after_tax_deduction')}</p>
        </div>
        <div className="bg-surface p-4 main-640:p-8 rounded-2xl border border-border shadow-sm">
          <p className="text-sm font-black text-content-muted uppercase">{t('reports.avg_order_value')}</p>
          <h3 className="text-base main-640:text-2xl font-black text-brand mt-1 main-640:mt-2">
            <PriceDisplay amount={nonCancelledOrders.length > 0 ? financialStats.totalSales / nonCancelledOrders.length : 0} />
          </h3>
          <p className="text-sm text-content-muted mt-0.5 main-640:mt-1 font-bold">{t('reports.based_on_orders', { n: nonCancelledOrders.length })}</p>
        </div>
        <div className="bg-surface p-4 main-640:p-8 rounded-2xl border border-border shadow-sm">
          <p className="text-sm font-black text-content-muted uppercase">{t('reports.total_returns_value')}</p>
          <h3 className="text-base main-640:text-2xl font-black text-danger mt-1 main-640:mt-2"><PriceDisplay amount={financialStats.totalReturnsValue} /></h3>
          <p className="text-sm text-content-muted mt-0.5 main-640:mt-1 font-bold">{t('common.status_cancelled')}</p>
        </div>
      </div>
    </div>
    </div>
  );
}
