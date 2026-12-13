import { AlertTriangle, ArrowDownToLine, ArrowUpFromLine, CalendarClock, Scale } from 'lucide-react';
import { PriceDisplay } from '../../PriceDisplay';
import { ReadingCard } from '../../readings/ReadingCard';
import { ReadingGrid } from '../../readings/ReadingGrid';
import { ReadingKpi } from '../../readings/ReadingKpi';
import type { TFunction } from 'i18next';
import type { VatSummary } from '../../../utils/vatReport';
import { nextVatReturn } from '../../../utils/vatReturnDeadline';
import { dateText } from '../../../lib/dateText';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/Reports.tsx. */
interface ReportsVatTabProps {
  t: TFunction<"translation", undefined>;
  vatStats: VatSummary;
  /** For the tests; today otherwise. */
  today?: Date;
}

export default function ReportsVatTab({ t, vatStats, today }: ReportsVatTabProps) {
  // The next return's deadline (seen-reports-by-role-study.md, ف13).
  const due = nextVatReturn(today);
  const soon = due.daysLeft <= 10;
  return (
    <div className="space-y-4 main-640:space-y-8">
      <div className="bg-[var(--seen-warning-bg)] border border-warning/15 text-warning rounded-2xl p-4 text-sm font-bold flex items-start gap-3">
        <AlertTriangle size={18} className="shrink-0 mt-0.5" />
        <span>{t('reports.vat_estimate_disclaimer')}</span>
      </div>

      <ReadingCard testId="vat-return-due" icon={<CalendarClock aria-hidden="true" />} tone={soon ? 'danger' : 'brand'}
        title={<span className={soon ? 'text-danger' : undefined}>{t('reports.vat_return_next', { quarter: due.quarter, year: due.year, date: dateText(due.deadline), count: due.daysLeft })}</span>}
        hint={t('reports.vat_return_basis')} />

      <ReadingGrid kind="kpis" className="main-1024:grid-cols-3">
        <ReadingKpi title={t('reports.vat_output_title')} icon={<ArrowUpFromLine aria-hidden="true" />}
          value={<PriceDisplay amount={vatStats.outputVat} />} detail={t('reports.vat_output_desc')} />
        <ReadingKpi title={t('reports.vat_input_title')} icon={<ArrowDownToLine aria-hidden="true" />} tone="warning"
          value={<PriceDisplay amount={vatStats.inputVat} />}
          detail={<>{t('reports.vat_input_desc')} <span role="note" className="text-warning">{t('reports.vat_input_estimate_note')}</span></>} />
        <ReadingKpi title={t('reports.vat_net_due')} icon={<Scale aria-hidden="true" />} tone={vatStats.netVatDue >= 0 ? 'danger' : 'success'}
          value={<PriceDisplay amount={Math.abs(vatStats.netVatDue)} />}
          detail={vatStats.netVatDue >= 0 ? t('reports.vat_payable') : t('reports.vat_refundable')} />
      </ReadingGrid>
    </div>
  );
}
