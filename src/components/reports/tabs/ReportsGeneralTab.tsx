import { ReadingGrid } from '../../readings/ReadingGrid';
import { ReadingKpi } from '../../readings/ReadingKpi';
import { ReadingNumber } from '../../readings/ReadingNumber';
import { AlertTriangle } from 'lucide-react';
import type { TFunction } from 'i18next';
import type { Order } from '../../../types';
import { PeriodReadings } from '../PeriodReadings';
import { StaffReadings } from '../StaffReadings';
import { useVerticalConfig } from '../../../hooks/useVerticalConfig';
import { sellsReadyMadeOnly } from '../../../services/verticalService';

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
  // A ready-made shop (seen-ready-made-vertical-task.md, phase 2 item 6): no orders to be late or on time.
  const readyMade = sellsReadyMadeOnly(useVerticalConfig().capabilities);
  return (
    <div className="space-y-6">
      <PeriodReadings dateRange={dateRange} filtered={filtered} orderWork={!readyMade} />
      <StaffReadings dateRange={dateRange} />
      {!readyMade && (
        <ReadingGrid kind="kpis" id="reports-general-grid">
          <ReadingKpi title={t('reports.delayed_orders')} icon={<AlertTriangle aria-hidden="true" />} tone="danger"
            value={<ReadingNumber>{orderStats.delayedCount.toLocaleString(locale)}</ReadingNumber>} />
        </ReadingGrid>
      )}
    </div>
  );
}
