import { ReadingGrid } from '../../readings/ReadingGrid';
import { ReadingKpi } from '../../readings/ReadingKpi';
import { ReadingNumber } from '../../readings/ReadingNumber';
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
      <ReadingGrid kind="kpis" id="reports-general-grid">
        <ReadingKpi title={t('reports.delayed_orders')} icon={<AlertTriangle aria-hidden="true" />} tone="danger"
          value={<ReadingNumber>{orderStats.delayedCount.toLocaleString(locale)}</ReadingNumber>} />
      </ReadingGrid>
    </div>
  );
}
