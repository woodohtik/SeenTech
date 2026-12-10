import React from 'react';
import { useTranslation } from 'react-i18next';
import { FileDown, Printer } from 'lucide-react';
import type { MeasurementUnit } from '../../utils/measurementUnits';
import type { SheetPieceInput } from '../printing/measurementSheetExport';
import { useMeasurementSheetExport } from './useMeasurementSheetExport';

/**
 * «ورقة المقاسات» (seen-measurement-templates-task.md, phase 6): download as
 * PDF or print -- blank (the settings) or filled with a customer's
 * measurements (the customer, the order; an order's pieces each on its own
 * sheet). Shown only where the measurements are, so whoever cannot see them
 * gets no sheet. The export code loads on the click (useMeasurementSheetExport).
 */
const BUTTON = 'inline-flex h-11 items-center gap-2 rounded-[8px] border border-border bg-surface px-3 text-sm font-bold text-content hover:border-brand disabled:opacity-50';

export default function MeasurementSheetButtons({ kind, values, pieces, customerName, orderNumber, unit, className }: {
  kind: 'blank' | 'filled';
  values?: object | null;
  pieces?: readonly SheetPieceInput[];
  customerName?: string | null;
  orderNumber?: string | number | null;
  unit: MeasurementUnit;
  className?: string;
}) {
  const { t } = useTranslation();
  const { available, busy, run } = useMeasurementSheetExport();

  if (!available) return null;

  const go = (mode: 'pdf' | 'print') => run(mode, { kind, values, pieces, customerName, orderNumber, unit });
  const title = t(kind === 'blank' ? 'measurement_sheet.blank_button' : 'measurement_sheet.button');
  return (
    <div role="group" aria-label={title} className={`flex flex-wrap items-center gap-2 ${className ?? ''}`}>
      <button type="button" className={BUTTON} disabled={!!busy} aria-busy={busy === 'pdf'} onClick={() => go('pdf')}
        aria-label={`${title}: ${t('measurement_sheet.download')}`}>
        <FileDown size={18} aria-hidden="true" />
        <span>{busy === 'pdf' ? t('measurement_sheet.preparing') : title}</span>
      </button>
      <button type="button" className={BUTTON} disabled={!!busy} aria-busy={busy === 'print'} onClick={() => go('print')}
        aria-label={`${title}: ${t('measurement_sheet.print')}`}>
        <Printer size={18} aria-hidden="true" />
        <span>{busy === 'print' ? t('measurement_sheet.preparing') : t('measurement_sheet.print')}</span>
      </button>
    </div>
  );
}
