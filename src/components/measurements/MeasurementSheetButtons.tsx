import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FileDown, Printer } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import { useVerticalConfig } from '../../hooks/useVerticalConfig';
import { useMeasurementTemplate } from '../../hooks/useMeasurementTemplate';
import { useStyleOptions } from '../../hooks/useStyleOptions';
import type { MeasurementUnit } from '../../utils/measurementUnits';

/**
 * «ورقة المقاسات» (seen-measurement-templates-task.md, phase 6): download as
 * PDF or print -- blank (the settings) or filled with a customer's
 * measurements (the customer, the order). Shown only where the measurements
 * are, so whoever cannot see them gets no sheet. The export code loads on
 * the click.
 */
const BUTTON = 'inline-flex h-11 items-center gap-2 rounded-[8px] border border-border bg-surface px-3 text-sm font-bold text-content hover:border-brand disabled:opacity-50';

export default function MeasurementSheetButtons({ kind, values, customerName, orderNumber, unit, className }: {
  kind: 'blank' | 'filled';
  values?: object | null;
  customerName?: string | null;
  orderNumber?: string | number | null;
  unit: MeasurementUnit;
  className?: string;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const { tenantId, capabilities } = useVerticalConfig();
  const set = capabilities.body_measurements === 'womens' ? 'womens' : 'thobe';
  const { template, settings } = useMeasurementTemplate(set);
  const { groups } = useStyleOptions();
  const [busy, setBusy] = useState<'pdf' | 'print' | null>(null);

  if (!capabilities.body_measurements) return null;

  const run = async (mode: 'pdf' | 'print') => {
    if (!tenantId || busy) return;
    setBusy(mode);
    try {
      const { exportMeasurementSheet } = await import('../printing/measurementSheetExport');
      await exportMeasurementSheet({
        mode, kind, set, template, groups, values, unit, secondLang: settings.sheetLanguage,
        tenantId, customerName, orderNumber,
      });
    } catch {
      toast.error(t('measurement_sheet.failed'));
    } finally {
      setBusy(null);
    }
  };

  const title = t(kind === 'blank' ? 'measurement_sheet.blank_button' : 'measurement_sheet.button');
  return (
    <div role="group" aria-label={title} className={`flex flex-wrap items-center gap-2 ${className ?? ''}`}>
      <button type="button" className={BUTTON} disabled={!!busy} aria-busy={busy === 'pdf'} onClick={() => run('pdf')}
        aria-label={`${title}: ${t('measurement_sheet.download')}`}>
        <FileDown size={18} aria-hidden="true" />
        <span>{busy === 'pdf' ? t('measurement_sheet.preparing') : title}</span>
      </button>
      <button type="button" className={BUTTON} disabled={!!busy} aria-busy={busy === 'print'} onClick={() => run('print')}
        aria-label={`${title}: ${t('measurement_sheet.print')}`}>
        <Printer size={18} aria-hidden="true" />
        <span>{busy === 'print' ? t('measurement_sheet.preparing') : t('measurement_sheet.print')}</span>
      </button>
    </div>
  );
}
