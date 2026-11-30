import { StatGrid } from '../../ui/StatGrid';
import { StatCard } from '../../ui/StatCard';
import { TrendingUp, ShoppingBag, DollarSign, AlertTriangle } from 'lucide-react';
import { PriceDisplay } from '../../PriceDisplay';
import { cn } from '../../../lib/utils';
import type { TFunction } from 'i18next';
import type { Order } from '../../../types';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/Reports.tsx. */
interface ReportsGeneralTabProps {
  t: TFunction<"translation", undefined>;
  financialStats: { totalRevenue: number; totalSales: number; totalTax: number; netProfit: number; totalReturnsValue: number; paymentChartData: { name: string; value: unknown; }[]; trendChartData: unknown[]; };
  filteredOrders: Order[];
  orderStats: { statusChartData: { name: string; value: number; key: string; }[]; delayedCount: number; delayedOrders: Order[]; avgTime: string; };
  locale: string;
}

export default function ReportsGeneralTab({ t, financialStats, filteredOrders, orderStats, locale }: ReportsGeneralTabProps) {
  return (
    <StatGrid id="reports-general-grid">
      {[
        { label: t('dashboard.total_revenue'), value: financialStats.totalRevenue, icon: DollarSign, color: 'text-success', bg: 'bg-success/10', isCurrency: true },
        { label: t('dashboard.admin.total_sales'), value: financialStats.totalSales, icon: TrendingUp, color: 'text-brand', bg: 'bg-brand/10', isCurrency: true },
        { label: t('dashboard.orders_count'), value: filteredOrders.length, icon: ShoppingBag, color: 'text-warning', bg: 'bg-warning/10', isCurrency: false },
        { label: t('reports.delayed_orders'), value: orderStats.delayedCount, icon: AlertTriangle, color: 'text-danger', bg: 'bg-danger/10', isCurrency: false },
      ].map((stat) => (
        <StatCard
          key={stat.label}
          label={stat.label}
          icon={<span aria-hidden="true" className={cn('flex h-12 w-12 items-center justify-center rounded-[12px]', stat.bg, stat.color)}><stat.icon size={24} /></span>}
          value={typeof stat.value === 'number' && stat.isCurrency
            ? <PriceDisplay amount={stat.value} />
            : stat.value.toLocaleString(locale)}
        />
      ))}
    </StatGrid>
  );
}
