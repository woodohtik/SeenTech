import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { BarChart3, PieChart as PieIcon, TrendingUp, Wallet } from 'lucide-react';
import { VerticalIcon } from '../../ui/VerticalIcon';
import { PriceDisplay } from '../../PriceDisplay';
import { ReadingCard } from '../../readings/ReadingCard';
import { ReadingTable } from '../../readings/ReadingTable';
import { ReadingRows } from '../../readings/ReadingRows';
import { ReadingBadge } from '../../readings/ReadingBadge';
import { ReadingEmpty } from '../../readings/ReadingEmpty';
import { ReadingGrid } from '../../readings/ReadingGrid';
import { ReadingNumber } from '../../readings/ReadingNumber';
import { motion } from 'motion/react';
import type { TFunction } from 'i18next';
import type { Order, UserRole } from '../../../types';
import type { DrillDownData } from '../drillDown';
import { CustomerTotals } from '../CustomerTotals';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/Reports.tsx. */
interface ReportsStaffTabProps {
  t: TFunction<"translation", undefined>;
  staffWithPerformance: { roleName: string; totalHandled: number; completed: number; active: number; rate: number; ordersToCount: Order[]; id: string; name: string; email: string; phone: string; role: UserRole; roleId?: string | null | undefined; status: "active" | "inactive"; pin?: string | undefined; mustChangePin?: boolean | undefined; tenantId: string; branchId?: string | undefined; isTest?: boolean | undefined; commission_type?: "percentage" | "fixed_amount" | undefined; commission_value?: number | undefined; has_seen_onboarding?: boolean | undefined; createdAt: string; }[];
  setDrillDown: React.Dispatch<React.SetStateAction<DrillDownData | null>>;
  staffStats: { performance: { name: string; sales: number; completed: number; role: UserRole; }[]; };
  customerStats: { topCustomers: { id: string; name: string; phone: string; totalSpent: number; orderCount: number; }[]; retentionChartData: { name: string; value: number; }[]; totalActiveCustomers: number; totalCustomers: number; retentionRate: number; };
}

export default function ReportsStaffTab({ t, staffWithPerformance, setDrillDown, staffStats, customerStats }: ReportsStaffTabProps) {
  const cashiers = staffStats.performance.filter(s => s.role === 'cashier' || s.role === 'owner' || s.role === 'admin');
  const topSales = Math.max(...staffStats.performance.map(x => x.sales), 1);
  // seen-readings-design-task.md, phase 2: each part a ReadingCard -- the table a
  // ReadingTable (rows under 640), the lists rows, the charts as they were inside.
  return (
    <div className="space-y-4 main-640:space-y-6">
      <ReadingCard title={t('reports.staff_performance_title')} hint={t('reports.staff_performance_desc')} icon={<TrendingUp aria-hidden="true" />}
        total={<ReadingBadge>{t('reports.staff_count', { n: staffWithPerformance.length })}</ReadingBadge>}>
        {staffWithPerformance.length === 0 ? <ReadingEmpty>{t('reports.no_staff_registered')}</ReadingEmpty> : (
          <ReadingTable caption={t('reports.staff_performance_title')}
            columns={[
              { key: 'name', label: t('common.employee') },
              { key: 'role', label: t('common.role') },
              { key: 'total', label: t('staff.total_tasks'), numeric: true },
              { key: 'active', label: t('staff.in_progress'), numeric: true },
              { key: 'done', label: t('staff.completed_tasks'), numeric: true },
              { key: 'rate', label: t('reports.completion_rate'), numeric: true },
              { key: 'more', label: t('common.details') },
            ]}
            rows={staffWithPerformance.map((member) => ({
              key: member.id,
              cells: {
                name: member.name,
                role: <ReadingBadge>{member.roleName}</ReadingBadge>,
                total: <ReadingNumber>{member.totalHandled}</ReadingNumber>,
                active: <ReadingNumber>{member.active}</ReadingNumber>,
                done: <ReadingNumber>{member.completed}</ReadingNumber>,
                rate: <ReadingNumber>{`${member.rate}%`}</ReadingNumber>,
                more: (
                  <button type="button"
                    onClick={() => setDrillDown({
                      title: t('reports.staff_orders_title', { name: member.name }),
                      data: member.ordersToCount,
                      columns: [
                        { key: 'orderNumber', label: t('dashboard.cashier.col_order_number') },
                        { key: 'customerName', label: t('common.customer') },
                        { key: 'totalAmount', label: t('common.amount'), type: 'currency' },
                        { key: 'orderDate', label: t('common.date'), type: 'date' },
                        { key: 'status', label: t('common.status'), type: 'status' }
                      ]
                    })}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-border px-3 text-sm font-bold text-brand hover:border-brand/50"
                    title={t('reports.view_staff_orders')}>
                    <TrendingUp size={14} aria-hidden="true" />
                    <span>{t('permissions.items.orders.orders_view.name')}</span>
                  </button>
                ),
              },
            }))} />
        )}
      </ReadingCard>

      <ReadingGrid kind="cards">
        <ReadingCard title={t('reports.staff_productivity')} hint={t('reports.staff_productivity_hint')} icon={<BarChart3 aria-hidden="true" />}>
          <div className="h-64 main-640:h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={staffStats.performance}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="currentColor" className="text-border" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 14, fontWeight: 700, fill: 'currentColor' }} className="text-content-muted" />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 14, fontWeight: 700, fill: 'currentColor' }} className="text-content-muted" />
                <Tooltip 
                  cursor={{ fill: 'var(--color-surface-muted)' }}
                  contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)', fontWeight: 800, backgroundColor: 'var(--color-surface)', color: 'var(--color-content)', fontSize: 14 }}
                />
                <Bar dataKey="completed" fill="var(--success)" radius={[6, 6, 0, 0]} name={t('reports.delivered_orders')} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ReadingCard>

        <ReadingCard title={t('reports.cashier_total_sales')} icon={<Wallet aria-hidden="true" />}>
          {cashiers.length === 0 ? <ReadingEmpty>{t('reports.no_staff_registered')}</ReadingEmpty> : (
            <ReadingRows rows={cashiers.map((s, i) => ({
              key: `${s.name}-${i}`,
              label: s.name,
              meta: (
                <span aria-hidden="true" className="mt-1 block h-1.5 overflow-hidden rounded-full bg-surface-muted">
                  <motion.span initial={{ width: 0 }} animate={{ width: `${(s.sales / topSales) * 100}%` }} className="block h-full rounded-full bg-brand" />
                </span>
              ),
              value: <PriceDisplay amount={s.sales} />,
            }))} />
          )}
        </ReadingCard>
      </ReadingGrid>

      <CustomerTotals t={t} total={customerStats.totalCustomers} active={customerStats.totalActiveCustomers} retentionRate={customerStats.retentionRate} />
      <ReadingGrid kind="cards">
        <ReadingCard title={t('reports.top_customers_title')} hint={t('reports.top_customers_hint')} icon={<VerticalIcon kind="best" />}
          total={<ReadingBadge>{t('reports.active_customers_count', { n: customerStats.totalActiveCustomers, count: customerStats.totalActiveCustomers })}</ReadingBadge>}>
          {customerStats.topCustomers.length === 0 ? <ReadingEmpty>{t('reports.no_customer_data')}</ReadingEmpty> : (
            <ReadingRows rows={customerStats.topCustomers.map((customer, index) => ({
              key: customer.id,
              label: <><ReadingNumber className="text-content-muted">{index + 1}</ReadingNumber> {customer.name}</>,
              meta: t('reports.customer_orders_count', { n: customer.orderCount, count: customer.orderCount }),
              value: <PriceDisplay amount={customer.totalSpent} />,
            }))} />
          )}
        </ReadingCard>

        <ReadingCard title={t('reports.customer_retention')} hint={t('reports.customer_retention_hint')} icon={<PieIcon aria-hidden="true" />}>
          <div className="h-64 main-640:h-80">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={customerStats.retentionChartData}
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={85}
                  paddingAngle={6}
                  dataKey="value"
                >
                  {customerStats.retentionChartData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={index === 0 ? 'var(--brand)' : 'var(--success)'} />
                  ))}
                </Pie>
                <Tooltip 
                  contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)', fontWeight: 800, backgroundColor: 'var(--color-surface)', color: 'var(--color-content)', fontSize: 14 }}
                />
                <Legend verticalAlign="bottom" height={36} iconType="circle" wrapperStyle={{ fontSize: 14, fontWeight: 700 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </ReadingCard>
      </ReadingGrid>
    </div>
  );
}
