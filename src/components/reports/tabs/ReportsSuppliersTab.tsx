import { XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area } from 'recharts';
import type { TooltipValueType } from 'recharts';
import { PriceDisplay } from '../../PriceDisplay';
import { cn } from '../../../lib/utils';
import { ResponsiveTable } from '../../ui/ResponsiveTable';
import type { TFunction } from 'i18next';
import type { PurchaseOrder } from '../../../types';
import type { DrillDownData } from '../drillDown';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/Reports.tsx. */
interface ReportsSuppliersTabProps {
  t: TFunction<"translation", undefined>;
  supplierStats: { totalPurchases: number; totalPurchaseReturns: number; supplierBreakdown: { net: number; id: string; name: string; purchases: number; returns: number; }[]; totalOutstandingBalance: number; purchasesTrend: { date: string; total: number; }[]; purchasesOnly: PurchaseOrder[]; returnsOnly: PurchaseOrder[]; };
  setDrillDown: React.Dispatch<React.SetStateAction<DrillDownData | null>>;
}

export default function ReportsSuppliersTab({ t, supplierStats, setDrillDown }: ReportsSuppliersTabProps) {
  return (
    <div className="space-y-4 main-640:space-y-8">
      <div className="grid grid-cols-2 main-900:grid-cols-4 gap-3 main-640:gap-6">
        {[
          { label: t('reports.sp_total_purchases'), value: supplierStats.totalPurchases, color: 'text-brand', bg: 'bg-brand/10' },
          { label: t('reports.sp_total_returns'), value: supplierStats.totalPurchaseReturns, color: 'text-danger', bg: 'bg-danger/10' },
          { label: t('reports.sp_net_purchases'), value: supplierStats.totalPurchases - supplierStats.totalPurchaseReturns, color: 'text-success', bg: 'bg-success/10' },
          { label: t('reports.sp_outstanding_balance'), value: supplierStats.totalOutstandingBalance, color: 'text-warning', bg: 'bg-warning/10' },
        ].map((stat, i) => (
          <div key={i} className="bg-surface p-3 main-640:p-6 rounded-2xl border border-border shadow-sm">
            <p className="text-sm font-black text-content-muted uppercase truncate">{stat.label}</p>
            <h3 className={cn("text-sm main-640:text-xl font-black mt-1 main-640:mt-2 truncate", stat.color)}><PriceDisplay amount={stat.value} /></h3>
          </div>
        ))}
      </div>
    
      <div className="bg-surface p-4 main-640:p-8 rounded-2xl border border-border shadow-sm">
        <h3 className="text-sm main-640:text-lg font-black text-content mb-6 main-640:mb-8">{t('reports.sp_purchases_trend')}</h3>
        <div className="h-64 main-640:h-80">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={supplierStats.purchasesTrend}>
              <defs>
                <linearGradient id="colorPurchases" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--brand)" stopOpacity={0.35}/>
                  <stop offset="100%" stopColor="var(--brand)" stopOpacity={0.0}/>
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="var(--border)" opacity={0.5} />
              <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fontSize: 14, fontWeight: 700, fill: 'var(--content-muted)' }} dy={6} />
              <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 14, fontWeight: 700, fill: 'var(--content-muted)' }} />
              <Tooltip
                contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)', fontWeight: 800, backgroundColor: 'var(--color-surface)', color: 'var(--color-content)', fontSize: 14 }}
                formatter={(value?: TooltipValueType) => <PriceDisplay amount={Number(value) || 0} />}
              />
              <Area type="monotone" dataKey="total" stroke="var(--brand)" strokeWidth={3} fillOpacity={1} fill="url(#colorPurchases)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    
      <div className="bg-surface p-4 main-640:p-8 rounded-2xl border border-border shadow-sm">
        <h3 className="text-sm main-640:text-lg font-black text-content mb-6 main-640:mb-8">{t('reports.sp_supplier_breakdown')}</h3>
        <div className="rounded-2xl border border-border overflow-hidden">
          <ResponsiveTable
            breakpoint="sm"
            cards={
              supplierStats.supplierBreakdown.length === 0 ? (
                <div className="text-center py-8 text-content-muted font-bold text-sm">
                  {t('reports.sp_no_purchases')}
                </div>
              ) : supplierStats.supplierBreakdown.map((s) => (
                <div key={s.id} className="p-4 space-y-3">
                  <div className="font-bold text-content">{s.name}</div>
                  <div className="grid grid-cols-3 gap-2 text-sm">
                    <div>
                      <div className="text-content-muted font-bold">{t('reports.sp_total_purchases')}</div>
                      <div className="font-black text-brand mt-0.5"><PriceDisplay amount={s.purchases} /></div>
                    </div>
                    <div>
                      <div className="text-content-muted font-bold">{t('reports.sp_total_returns')}</div>
                      <div className="font-black text-danger mt-0.5"><PriceDisplay amount={s.returns} /></div>
                    </div>
                    <div>
                      <div className="text-content-muted font-bold">{t('reports.sp_net_purchases')}</div>
                      <div className="font-black text-success mt-0.5"><PriceDisplay amount={s.net} /></div>
                    </div>
                  </div>
                  <button
                    onClick={() => setDrillDown({
                      title: t('reports.sp_supplier_orders_title', { name: s.name }),
                      data: [...supplierStats.purchasesOnly, ...supplierStats.returnsOnly].filter(po => (po.supplierId || (po as any).supplier_id) === s.id),
                      columns: [
                        { key: 'poNumber', label: t('procurement.po_number', 'رقم السند') },
                        { key: 'orderDate', label: t('common.date'), type: 'date' },
                        { key: 'totalAmount', label: t('common.amount'), type: 'currency' },
                        { key: 'status', label: t('common.status'), type: 'status' }
                      ]
                    })}
                    className="w-full min-h-[44px] bg-brand/10 text-brand hover:bg-brand/20 rounded-xl text-sm font-black transition-all cursor-pointer"
                  >
                    {t('common.details')}
                  </button>
                </div>
              ))
            }
            table={
              <table className="w-full text-right min-w-max">
                <thead>
                  <tr className="bg-surface-muted border-b border-border">
                    <th className="px-6 py-4 text-sm font-black text-content-muted uppercase">{t('procurement.po_supplier', 'المورد')}</th>
                    <th className="px-6 py-4 text-sm font-black text-content-muted uppercase">{t('reports.sp_total_purchases')}</th>
                    <th className="px-6 py-4 text-sm font-black text-content-muted uppercase">{t('reports.sp_total_returns')}</th>
                    <th className="px-6 py-4 text-sm font-black text-content-muted uppercase">{t('reports.sp_net_purchases')}</th>
                    <th className="px-6 py-4 text-sm font-black text-content-muted uppercase">{t('common.details')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {supplierStats.supplierBreakdown.map((s) => (
                    <tr key={s.id} className="hover:bg-surface-muted/50 transition-colors">
                      <td className="px-6 py-4 font-bold text-content">{s.name}</td>
                      <td className="px-6 py-4 font-black text-brand"><PriceDisplay amount={s.purchases} /></td>
                      <td className="px-6 py-4 font-black text-danger"><PriceDisplay amount={s.returns} /></td>
                      <td className="px-6 py-4 font-black text-success"><PriceDisplay amount={s.net} /></td>
                      <td className="px-6 py-4">
                        <button
                          onClick={() => setDrillDown({
                            title: t('reports.sp_supplier_orders_title', { name: s.name }),
                            data: [...supplierStats.purchasesOnly, ...supplierStats.returnsOnly].filter(po => (po.supplierId || (po as any).supplier_id) === s.id),
                            columns: [
                              { key: 'poNumber', label: t('procurement.po_number', 'رقم السند') },
                              { key: 'orderDate', label: t('common.date'), type: 'date' },
                              { key: 'totalAmount', label: t('common.amount'), type: 'currency' },
                              { key: 'status', label: t('common.status'), type: 'status' }
                            ]
                          })}
                          className="px-3 py-1.5 bg-brand/10 text-brand hover:bg-brand/20 rounded-xl text-sm font-black transition-all cursor-pointer"
                        >
                          {t('common.details')}
                        </button>
                      </td>
                    </tr>
                  ))}
                  {supplierStats.supplierBreakdown.length === 0 && (
                    <tr>
                      <td colSpan={5} className="text-center py-8 text-content-muted font-bold text-sm">
                        {t('reports.sp_no_purchases')}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            }
          />
        </div>
      </div>
    </div>
  );
}
