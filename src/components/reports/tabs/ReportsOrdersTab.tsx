import { getOrderPhase } from '../../../utils/orderStage';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { AlertTriangle, BarChart3, Clock } from 'lucide-react';
import { ReadingCard } from '../../readings/ReadingCard';
import { ReadingGrid } from '../../readings/ReadingGrid';
import { ReadingKpi } from '../../readings/ReadingKpi';
import { ReadingNumber } from '../../readings/ReadingNumber';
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
  const openDelayed = () => setDrillDown({
    title: t('reports.delayed_orders_title'),
    data: orderStats.delayedOrders,
    columns: [
      { key: 'id', label: t('dashboard.cashier.col_order_number') },
      { key: 'customerName', label: t('common.customer') },
      { key: 'orderDate', label: t('reports.col_order_date'), type: 'date' },
      { key: 'status', label: t('reports.col_current_status'), type: 'status' }
    ]
  });
  // seen-readings-design-task.md, phase 2: the two numbers first, then the chart in a card.
  return (
    <div className="space-y-4 main-640:space-y-6">
      <ReadingGrid kind="kpis">
        <ReadingKpi title={t('reports.completion_time')} icon={<Clock aria-hidden="true" />} tone="warning"
          value={t('reports.days_value', { n: orderStats.avgTime })} detail={t('reports.from_order_to_delivery')} />
        <ReadingKpi title={t('reports.delayed_orders')} icon={<AlertTriangle aria-hidden="true" />} tone="danger"
          value={<ReadingNumber>{orderStats.delayedCount}</ReadingNumber>} detail={t('reports.over_seven_working_days')}
          onClick={openDelayed} />
      </ReadingGrid>

      <ReadingCard title={t('reports.current_order_statuses')} icon={<BarChart3 aria-hidden="true" />}>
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
      </ReadingCard>

      <RecentOrders t={t} orders={filteredOrders} stages={workflowStages} lang={i18n.language} />
    </div>
  );
}
