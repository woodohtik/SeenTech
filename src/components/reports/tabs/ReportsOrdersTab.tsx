import { getOrderPhase } from '../../../utils/orderStage';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Clock, AlertTriangle } from 'lucide-react';
import type { TFunction } from 'i18next';
import type { Order } from '../../../types';
import type { WorkflowStage } from '../../../types/expansion';
import type { DrillDownData } from '../drillDown';
import { RecentOrders } from '../RecentOrders';
import i18n from '../../../i18n/config';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/Reports.tsx. */
interface ReportsOrdersTabProps {
  t: TFunction<"translation", undefined>;
  orderStats: { statusChartData: { name: string; value: number; key: string; }[]; delayedCount: number; delayedOrders: Order[]; avgTime: string; };
  setDrillDown: React.Dispatch<React.SetStateAction<DrillDownData | null>>;
  filteredOrders: Order[];
  workflowStages: WorkflowStage[];
}

export default function ReportsOrdersTab({ t, orderStats, setDrillDown, filteredOrders, workflowStages }: ReportsOrdersTabProps) {
  return (
    <div className="grid grid-cols-1 main-900:grid-cols-3 gap-4 main-640:gap-8">
      {/* Order Status Bar Chart */}
      <div className="main-900:col-span-2 bg-surface p-4 main-640:p-8 rounded-2xl border border-border shadow-sm">
        <h3 className="text-sm main-640:text-lg font-black text-content mb-6 main-640:mb-8">{t('reports.current_order_statuses')}</h3>
        <div className="h-64 main-640:h-80">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={orderStats.statusChartData} margin={{ top: 10, right: 10, left: 0, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="currentColor" className="text-border" />
              <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 14, fontWeight: 700, fill: 'currentColor' }} className="text-content-muted" />
              <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 14, fontWeight: 700, fill: 'currentColor' }} className="text-content-muted" />
              <Tooltip 
                cursor={{ fill: 'var(--color-surface-muted)' }}
                contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)', fontWeight: 800, backgroundColor: 'var(--color-surface)', color: 'var(--color-content)', fontSize: 14 }}
              />
              <Bar
                dataKey="value"
                fill="var(--brand)"
                radius={[6, 6, 0, 0]}
                cursor="pointer"
                onClick={(data) => setDrillDown({
                  title: t('reports.drilldown_orders_title', { name: data.name }),
                  data: filteredOrders.filter(o => getOrderPhase(o as any, workflowStages) === data.key),
                  columns: [
                    { key: 'id', label: t('dashboard.cashier.col_order_number') },
                    { key: 'customerName', label: t('common.customer') },
                    { key: 'totalAmount', label: t('common.amount'), type: 'currency' },
                    { key: 'orderDate', label: t('common.date'), type: 'date' },
                    { key: 'status', label: t('common.status'), type: 'status' }
                  ]
                })}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    
      {/* KPIs */}
      <div className="grid grid-cols-2 main-900:grid-cols-1 gap-3 main-640:gap-6">
        <div className="bg-surface p-4 main-640:p-8 rounded-2xl border border-border cursor-default flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 main-640:gap-4 mb-2 main-640:mb-4">
              <div className="p-2 bg-[var(--seen-warning-bg)] text-warning rounded-lg main-640:rounded-xl shrink-0"><Clock size={16} className="main-640:w-6 main-640:h-6" /></div>
              <h4 className="font-black text-sm main-640:text-base text-content">{t('reports.completion_time')}</h4>
            </div>
            <h3 className="text-lg main-640:text-3xl font-black text-content">{t('reports.days_value', { n: orderStats.avgTime })}</h3>
          </div>
          <p className="text-sm text-content-muted font-bold mt-2">{t('reports.from_order_to_delivery')}</p>
        </div>
    
        <div 
          className="bg-surface p-4 main-640:p-8 rounded-2xl border border-border shadow-sm cursor-pointer hover:border-danger/30 transition-all flex flex-col justify-between"
          onClick={() => setDrillDown({
            title: t('reports.delayed_orders_title'),
            data: orderStats.delayedOrders,
            columns: [
              { key: 'id', label: t('dashboard.cashier.col_order_number') },
              { key: 'customerName', label: t('common.customer') },
              { key: 'orderDate', label: t('reports.col_order_date'), type: 'date' },
              { key: 'status', label: t('reports.col_current_status'), type: 'status' }
            ]
          })}
        >
          <div>
            <div className="flex items-center gap-2 main-640:gap-4 mb-2 main-640:mb-4">
              <div className="p-2 bg-[var(--seen-danger-bg)] text-danger rounded-lg main-640:rounded-xl shrink-0"><AlertTriangle size={16} className="main-640:w-6 main-640:h-6" /></div>
              <h4 className="font-black text-sm main-640:text-base text-content">{t('reports.delayed_orders')}</h4>
            </div>
            <h3 className="text-lg main-640:text-3xl font-black text-danger">{orderStats.delayedCount}</h3>
          </div>
          <p className="text-sm text-content-muted font-bold mt-2">{t('reports.over_seven_working_days')}</p>
        </div>
      </div>
      <div className="main-900:col-span-3">
        <RecentOrders t={t} orders={filteredOrders} stages={workflowStages} lang={i18n.language} />
      </div>
    </div>
  );
}
