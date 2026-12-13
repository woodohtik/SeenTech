import { XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area } from 'recharts';
import type { TooltipValueType } from 'recharts';
import { PriceDisplay } from '../../PriceDisplay';
import { ReadingCard } from '../../readings/ReadingCard';
import { ReadingTable } from '../../readings/ReadingTable';
import { ReadingEmpty } from '../../readings/ReadingEmpty';
import { ReadingGrid } from '../../readings/ReadingGrid';
import { ReadingKpi } from '../../readings/ReadingKpi';
import { Building2, PackageMinus, ShoppingCart, TrendingUp, Wallet } from 'lucide-react';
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
  const details = (s: { id: string; name: string }) => () => setDrillDown({
    title: t('reports.sp_supplier_orders_title', { name: s.name }),
    data: [...supplierStats.purchasesOnly, ...supplierStats.returnsOnly].filter(po => (po.supplierId || (po as any).supplier_id) === s.id),
    columns: [
      { key: 'poNumber', label: t('procurement.po_number', 'رقم السند') },
      { key: 'orderDate', label: t('common.date'), type: 'date' },
      { key: 'totalAmount', label: t('common.amount'), type: 'currency' },
      { key: 'status', label: t('common.status'), type: 'status' }
    ]
  });
  // seen-readings-design-task.md, phase 2: number cards, the chart in a card, the suppliers a ReadingTable.
  return (
    <div className="space-y-4 main-640:space-y-6">
      <ReadingGrid kind="kpis">
        <ReadingKpi title={t('reports.sp_total_purchases')} icon={<ShoppingCart aria-hidden="true" />} value={<PriceDisplay amount={supplierStats.totalPurchases} />} />
        <ReadingKpi title={t('reports.sp_total_returns')} icon={<PackageMinus aria-hidden="true" />} tone="danger" value={<PriceDisplay amount={supplierStats.totalPurchaseReturns} />} />
        <ReadingKpi title={t('reports.sp_net_purchases')} icon={<Wallet aria-hidden="true" />} tone="success" value={<PriceDisplay amount={supplierStats.totalPurchases - supplierStats.totalPurchaseReturns} />} />
        <ReadingKpi title={t('reports.sp_outstanding_balance')} icon={<Building2 aria-hidden="true" />} tone="warning" value={<PriceDisplay amount={supplierStats.totalOutstandingBalance} />} />
      </ReadingGrid>

      <ReadingCard title={t('reports.sp_purchases_trend')} icon={<TrendingUp aria-hidden="true" />}>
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
      </ReadingCard>

      <ReadingCard title={t('reports.sp_supplier_breakdown')} icon={<Building2 aria-hidden="true" />}>
        {supplierStats.supplierBreakdown.length === 0 ? <ReadingEmpty>{t('reports.sp_no_purchases')}</ReadingEmpty> : (
          <ReadingTable caption={t('reports.sp_supplier_breakdown')}
            columns={[
              { key: 'name', label: t('procurement.po_supplier', 'المورد') },
              { key: 'purchases', label: t('reports.sp_total_purchases'), numeric: true },
              { key: 'returns', label: t('reports.sp_total_returns'), numeric: true },
              { key: 'net', label: t('reports.sp_net_purchases'), numeric: true },
              { key: 'more', label: t('common.details') },
            ]}
            rows={supplierStats.supplierBreakdown.map((s) => ({
              key: s.id,
              cells: {
                name: s.name,
                purchases: <PriceDisplay amount={s.purchases} />,
                returns: <PriceDisplay amount={s.returns} />,
                net: <PriceDisplay amount={s.net} />,
                more: (
                  <button type="button" onClick={details(s)}
                    className="inline-flex min-h-11 items-center rounded-xl border border-border px-3 text-sm font-bold text-brand hover:border-brand/50">
                    {t('common.details')}
                  </button>
                ),
              },
            }))} />
        )}
      </ReadingCard>
    </div>
  );
}
