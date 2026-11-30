import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Package, CheckCircle2, AlertTriangle } from 'lucide-react';
import type { TFunction } from 'i18next';
import type { InventoryItem } from '../../../types';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/Reports.tsx. */
interface ReportsInventoryTabProps {
  t: TFunction<"translation", undefined>;
  inventoryStats: { lowStockItems: InventoryItem[]; topItems: InventoryItem[]; };
}

export default function ReportsInventoryTab({ t, inventoryStats }: ReportsInventoryTabProps) {
  return (
    <div className="grid grid-cols-1 main-900:grid-cols-2 gap-4 main-640:gap-8">
      {/* Low Stock Alerts */}
      <div className="bg-surface p-4 main-640:p-8 rounded-2xl border border-border shadow-sm">
        <div className="flex items-center justify-between mb-6 main-640:mb-8">
          <h3 className="text-sm main-640:text-lg font-black text-content flex items-center gap-1.5 main-640:gap-2">
            <AlertTriangle className="text-danger shrink-0 main-640:w-5 main-640:h-5" size={18} />
            {t('reports.low_stock_alerts')}
          </h3>
          <span className="px-2.5 py-0.5 main-640:px-3 main-640:py-1 bg-[var(--seen-danger-bg)] text-danger rounded-full text-sm font-black">
            {t('reports.items_count', { n: inventoryStats.lowStockItems.length })}
          </span>
        </div>
        <div className="space-y-3 main-640:space-y-4 max-h-[320px] overflow-y-auto pr-1">
          {inventoryStats.lowStockItems.length > 0 ? (
            inventoryStats.lowStockItems.map(item => (
              <div key={item.id} className="flex items-center justify-between p-3 main-640:p-4 bg-surface-muted rounded-xl main-640:rounded-2xl">
                <div className="flex items-center gap-2 main-640:gap-3">
                  <div className="w-8 h-8 main-640:w-10 main-640:h-10 bg-surface rounded-lg main-640:rounded-xl flex items-center justify-center text-danger shadow-sm shrink-0">
                    <Package size={16} className="main-640:w-5 main-640:h-5" />
                  </div>
                  <div>
                    <p className="text-sm font-black text-content truncate max-w-[120px] main-640:max-w-none">{item.name}</p>
                    <p className="text-sm text-content-muted font-bold">{t('reports.min_threshold_value', { value: item.minThreshold, unit: item.unit })}</p>
                  </div>
                </div>
                <div className="text-left">
                  <p className="text-sm font-black text-danger">{item.quantity} {item.unit}</p>
                  <p className="text-sm text-content-muted font-bold">{t('reports.current_quantity')}</p>
                </div>
              </div>
            ))
          ) : (
            <div className="text-center py-12">
              <CheckCircle2 size={40} className="text-success/20 mx-auto mb-3 main-640:w-12 main-640:h-12" />
              <p className="text-content-muted font-bold text-sm">{t('reports.stock_healthy')}</p>
            </div>
          )}
        </div>
      </div>
    
      {/* Top Consumed Items */}
      <div className="bg-surface p-4 main-640:p-8 rounded-2xl border border-border shadow-sm">
        <h3 className="text-sm main-640:text-lg font-black text-content mb-6 main-640:mb-8">{t('reports.most_available_items')}</h3>
        <div className="h-64 main-640:h-80">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={inventoryStats.topItems} layout="vertical" margin={{ left: 10, right: 10 }}>
              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="currentColor" className="text-border" />
              <XAxis type="number" axisLine={false} tickLine={false} tick={{ fontSize: 14, fontWeight: 700, fill: 'currentColor' }} className="text-content-muted" />
              <YAxis dataKey="name" type="category" axisLine={false} tickLine={false} tick={{ fontSize: 14, fontWeight: 700, fill: 'currentColor' }} className="text-content-muted" width={90} />
              <Tooltip 
                cursor={{ fill: 'var(--color-surface-muted)' }}
                contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)', fontWeight: 800, backgroundColor: 'var(--color-surface)', color: 'var(--color-content)', fontSize: 14 }}
              />
              <Bar dataKey="quantity" fill="var(--brand)" radius={[0, 6, 6, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
