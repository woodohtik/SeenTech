import { AlertTriangle } from 'lucide-react';
import { PriceDisplay } from '../../PriceDisplay';
import { cn } from '../../../lib/utils';
import type { TFunction } from 'i18next';
import type { VatSummary } from '../../../utils/vatReport';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/Reports.tsx. */
interface ReportsVatTabProps {
  t: TFunction<"translation", undefined>;
  vatStats: VatSummary;
}

export default function ReportsVatTab({ t, vatStats }: ReportsVatTabProps) {
  return (
    <div className="space-y-4 main-640:space-y-8">
      <div className="bg-[var(--seen-warning-bg)] border border-warning/15 text-warning rounded-2xl p-4 text-sm font-bold flex items-start gap-3">
        <AlertTriangle size={18} className="shrink-0 mt-0.5" />
        <span>{t('reports.vat_estimate_disclaimer')}</span>
      </div>
    
      <div className="grid grid-cols-1 main-640:grid-cols-3 gap-3 main-640:gap-6">
        <div className="bg-surface p-4 main-640:p-8 rounded-2xl border border-border shadow-sm">
          <p className="text-sm font-black text-content-muted uppercase">{t('reports.vat_output')}</p>
          <h3 className="text-base main-640:text-2xl font-black text-brand mt-1 main-640:mt-2"><PriceDisplay amount={vatStats.outputVat} /></h3>
          <p className="text-sm text-content-muted mt-0.5 main-640:mt-1 font-bold">{t('reports.vat_output_desc')}</p>
        </div>
        <div className="bg-surface p-4 main-640:p-8 rounded-2xl border border-border shadow-sm">
          <p className="text-sm font-black text-content-muted uppercase">{t('reports.vat_input')}</p>
          <h3 className="text-base main-640:text-2xl font-black text-warning mt-1 main-640:mt-2"><PriceDisplay amount={vatStats.inputVat} /></h3>
          <p className="text-sm text-content-muted mt-0.5 main-640:mt-1 font-bold">{t('reports.vat_input_desc')}</p>
          <p role="note" className="text-sm text-warning mt-1 font-black">{t('reports.vat_input_estimate_note')}</p>
        </div>
        <div className="bg-surface p-4 main-640:p-8 rounded-2xl border border-border shadow-sm">
          <p className="text-sm font-black text-content-muted uppercase">{t('reports.vat_net_due')}</p>
          <h3 className={cn("text-base main-640:text-2xl font-black mt-1 main-640:mt-2", vatStats.netVatDue >= 0 ? 'text-danger' : 'text-success')}>
            <PriceDisplay amount={Math.abs(vatStats.netVatDue)} />
          </h3>
          <p className="text-sm text-content-muted mt-0.5 main-640:mt-1 font-bold">
            {vatStats.netVatDue >= 0 ? t('reports.vat_payable') : t('reports.vat_refundable')}
          </p>
        </div>
      </div>
    </div>
  );
}
