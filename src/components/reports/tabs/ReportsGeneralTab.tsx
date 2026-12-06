import { StatGrid } from '../../ui/StatGrid';
import { StatCard } from '../../ui/StatCard';
import { AlertTriangle } from 'lucide-react';
import type { TFunction } from 'i18next';
import type { Order } from '../../../types';
import { PeriodReadings } from '../PeriodReadings';
import { StaffReadings } from '../StaffReadings';

/**
 * seen-split-large-files-task.md, wave C: moved from src/components/Reports.tsx.
 * seen-reports-by-role-study.md, phase 5d: the headline numbers are the
 * database's (PeriodReadings); the late orders (the same definition,
 * utils/orderLateness) open their list on the orders tab. Phase 6a: the
 * cash differences and discounts by employee (StaffReadings).
 */
interface ReportsGeneralTabProps {
  t: TFunction<"translation", undefined>;
  dateRange: { start: string; end: string };
  /** An employee, payment or search filter is on (it works on the lists). */
  filtered: boolean;
  orderStats: { statusChartData: { name: string; value: number; key: string; }[]; delayedCount: number; delayedOrders: Order[]; avgTime: string; };
  locale: string;
}

export default function ReportsGeneralTab({ t, dateRange, filtered, orderStats, locale }: ReportsGeneralTabProps) {
  return (
    <div className="space-y-6">
      <PeriodReadings dateRange={dateRange} filtered={filtered} />
      <StaffReadings dateRange={dateRange} />
      <StatGrid id="reports-general-grid">
        <StatCard
          label={t('reports.delayed_orders')}
          icon={<span aria-hidden="true" className="flex h-12 w-12 items-center justify-center rounded-[12px] bg-danger/10 text-danger"><AlertTriangle size={24} /></span>}
          value={orderStats.delayedCount.toLocaleString(locale)}
        />
      </StatGrid>
    </div>
  );
}
