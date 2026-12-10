import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { TrendingUp, User } from 'lucide-react';
import { PriceDisplay } from '../../PriceDisplay';
import { ResponsiveTable } from '../../ui/ResponsiveTable';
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
  return (
    <div className="space-y-4 main-640:space-y-8">
      {/* Detailed Employee Performance Table */}
      <div className="bg-surface p-4 main-640:p-8 rounded-2xl border border-border shadow-sm space-y-6">
        <div className="flex flex-col main-640:flex-row main-640:items-center justify-between gap-4">
          <div>
            <h3 className="text-base main-640:text-xl font-black text-content flex items-center gap-2">
              <TrendingUp className="text-brand shrink-0" size={22} />
              {t('reports.staff_performance_title')}
            </h3>
            <p className="text-sm font-medium text-content-muted mt-1">
              {t('reports.staff_performance_desc')}
            </p>
          </div>
          <span className="px-3.5 py-1.5 bg-brand/10 text-brand rounded-full text-sm font-black self-start main-640:self-auto">
            {t('reports.staff_count', { n: staffWithPerformance.length })}
          </span>
        </div>
    
        <div className="rounded-2xl border border-border overflow-hidden">
          <ResponsiveTable
            breakpoint="sm"
            cards={
              staffWithPerformance.length === 0 ? (
                <div className="text-center py-8 text-content-muted font-bold text-sm">
                  {t('reports.no_staff_registered')}
                </div>
              ) : staffWithPerformance.map((member) => (
                <div key={member.id} className="p-4 space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-brand/10 flex items-center justify-center text-brand font-black shrink-0">
                      {member.name.charAt(0)}
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-content">{member.name}</div>
                      <span className="text-sm font-bold text-content-muted bg-surface-muted px-2.5 py-0.5 rounded-full inline-block mt-1">
                        {member.roleName}
                      </span>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-sm">
                    <div>
                      <div className="text-content-muted font-bold">{t('staff.total_tasks')}</div>
                      <div className="font-black text-content mt-0.5">{member.totalHandled}</div>
                    </div>
                    <div>
                      <div className="text-content-muted font-bold">{t('staff.in_progress')}</div>
                      <div className="font-black text-brand mt-0.5">{member.active}</div>
                    </div>
                    <div>
                      <div className="text-content-muted font-bold">{t('staff.completed_tasks')}</div>
                      <div className="font-black text-success mt-0.5">{member.completed}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="flex-1 h-2 bg-surface-muted rounded-full overflow-hidden">
                      <div className="h-full bg-brand transition-all" style={{ width: `${member.rate}%` }} />
                    </div>
                    <span className="text-sm font-black text-brand">{member.rate}%</span>
                  </div>
                  <button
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
                    className="w-full min-h-[44px] bg-brand/10 text-brand hover:bg-brand/20 rounded-xl text-sm font-black transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <TrendingUp size={14} />
                    <span>{t('permissions.items.orders.orders_view.name')}</span>
                  </button>
                </div>
              ))
            }
            table={
              <table className="w-full text-right min-w-max">
                <thead>
                  <tr className="bg-surface-muted border-b border-border">
                    <th className="px-6 py-4 text-sm font-black text-content-muted uppercase">{t('common.employee')}</th>
                    <th className="px-6 py-4 text-sm font-black text-content-muted uppercase">{t('common.role')}</th>
                    <th className="px-6 py-4 text-sm font-black text-content-muted uppercase">{t('staff.total_tasks')}</th>
                    <th className="px-6 py-4 text-sm font-black text-content-muted uppercase">{t('staff.in_progress')}</th>
                    <th className="px-6 py-4 text-sm font-black text-content-muted uppercase">{t('staff.completed_tasks')}</th>
                    <th className="px-6 py-4 text-sm font-black text-content-muted uppercase">{t('reports.completion_rate')}</th>
                    <th className="px-6 py-4 text-sm font-black text-content-muted uppercase">{t('common.details')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {staffWithPerformance.map((member) => (
                    <tr key={member.id} className="hover:bg-surface-muted/50 transition-colors">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-brand/10 flex items-center justify-center text-brand font-black">
                            {member.name.charAt(0)}
                          </div>
                          <span className="font-bold text-content">{member.name}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className="text-sm font-bold text-content-muted bg-surface-muted px-2.5 py-1 rounded-full">
                          {member.roleName}
                        </span>
                      </td>
                      <td className="px-6 py-4 font-black text-content">{member.totalHandled}</td>
                      <td className="px-6 py-4 font-black text-brand">{member.active}</td>
                      <td className="px-6 py-4 font-black text-success">{member.completed}</td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3 min-w-[140px]">
                          <div className="flex-1 h-2 bg-surface-muted rounded-full overflow-hidden">
                            <div className="h-full bg-brand transition-all" style={{ width: `${member.rate}%` }} />
                          </div>
                          <span className="text-sm font-black text-brand">{member.rate}%</span>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <button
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
                          className="px-3 py-1.5 bg-brand/10 text-brand hover:bg-brand/20 rounded-xl text-sm font-black transition-all flex items-center gap-1.5 cursor-pointer"
                          title={t('reports.view_staff_orders')}
                        >
                          <TrendingUp size={14} />
                          <span>{t('permissions.items.orders.orders_view.name')}</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                  {staffWithPerformance.length === 0 && (
                    <tr>
                      <td colSpan={7} className="text-center py-8 text-content-muted font-bold text-sm">
                        {t('reports.no_staff_registered')}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            }
          />
        </div>
      </div>
    
      {/* Staff Section */}
      <div className="grid grid-cols-1 main-900:grid-cols-2 gap-4 main-640:gap-8">
        {/* Staff Productivity */}
        <div className="bg-surface p-4 main-640:p-8 rounded-2xl border border-border shadow-sm">
          <h3 className="text-sm main-640:text-lg font-black text-content mb-6 main-640:mb-8">{t('reports.staff_productivity')}</h3>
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
        </div>
    
        {/* Staff Sales */}
        <div className="bg-surface p-4 main-640:p-8 rounded-2xl border border-border shadow-sm">
          <h3 className="text-sm main-640:text-lg font-black text-content mb-6 main-640:mb-8">{t('reports.cashier_total_sales')}</h3>
          <div className="space-y-4 main-640:space-y-6">
            {staffStats.performance.filter(s => s.role === 'cashier' || s.role === 'owner' || s.role === 'admin').map((s, i) => (
              <div key={i} className="flex items-center gap-3 main-640:gap-4">
                <div className="w-10 h-10 main-640:w-12 main-640:h-12 bg-surface-muted rounded-xl main-640:rounded-2xl flex items-center justify-center text-content-muted shrink-0">
                  <User size={20} className="main-640:w-6 main-640:h-6" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex justify-between items-center mb-1.5 main-640:mb-2">
                    <span className="text-sm font-black text-content truncate">{s.name}</span>
                    <span className="text-sm font-black text-brand shrink-0"><PriceDisplay amount={s.sales} /></span>
                  </div>
                  <div className="h-1.5 main-640:h-2 bg-surface-muted rounded-full overflow-hidden">
                    <motion.div 
                      initial={{ width: 0 }}
                      animate={{ width: `${(s.sales / Math.max(...staffStats.performance.map(x => x.sales), 1)) * 100}%` }}
                      className="h-full bg-brand rounded-full"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    
      {/* Customer Insights Section */}
      <CustomerTotals t={t} total={customerStats.totalCustomers} active={customerStats.totalActiveCustomers} retentionRate={customerStats.retentionRate} />
      <div className="grid grid-cols-1 main-900:grid-cols-2 gap-4 main-640:gap-8">
        {/* Top Customers */}
        <div className="bg-surface p-4 main-640:p-8 rounded-2xl border border-border shadow-sm">
          <div className="flex items-center justify-between mb-6 main-640:mb-8">
            <h3 className="text-sm main-640:text-lg font-black text-content">{t('reports.top_customers')}</h3>
            <span className="px-2.5 py-0.5 main-640:px-3 main-640:py-1 bg-brand/10 text-brand rounded-full text-sm font-black">
              {t('reports.active_customers_count', { n: customerStats.totalActiveCustomers })}
            </span>
          </div>
          <div className="space-y-3 main-640:space-y-4">
            {customerStats.topCustomers.map((customer, index) => (
              <div key={customer.id} className="flex items-center justify-between p-3 main-640:p-4 bg-surface-muted rounded-xl main-640:rounded-2xl">
                <div className="flex items-center gap-2 main-640:gap-3">
                  <div className="w-8 h-8 main-640:w-10 main-640:h-10 bg-brand text-white rounded-lg main-640:rounded-xl flex items-center justify-center font-black shadow-sm text-sm shrink-0">
                    {index + 1}
                  </div>
                  <div>
                    <p className="text-sm font-black text-content truncate max-w-[120px] main-640:max-w-none">{customer.name}</p>
                    <p className="text-sm text-content-muted font-bold">{t('reports.customer_orders_count', { n: customer.orderCount })}</p>
                  </div>
                </div>
                <div className="text-left">
                  <p className="text-sm font-black text-brand"><PriceDisplay amount={customer.totalSpent} /></p>
                  <p className="text-sm text-content-muted font-bold">{t('reports.total_purchases')}</p>
                </div>
              </div>
            ))}
            {customerStats.topCustomers.length === 0 && (
              <div className="text-center py-8 text-content-muted font-bold text-sm">
                {t('reports.no_customer_data')}
              </div>
            )}
          </div>
        </div>
    
        {/* Customer Retention */}
        <div className="bg-surface p-4 main-640:p-8 rounded-2xl border border-border shadow-sm">
          <h3 className="text-sm main-640:text-lg font-black text-content mb-6 main-640:mb-8">{t('reports.customer_retention')}</h3>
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
        </div>
      </div>
    </div>
  );
}
