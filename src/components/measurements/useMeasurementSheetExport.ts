import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '../../contexts/ToastContext';
import { useVerticalConfig } from '../../hooks/useVerticalConfig';
import { useMeasurementTemplate } from '../../hooks/useMeasurementTemplate';
import { useStyleOptions } from '../../hooks/useStyleOptions';
import type { MeasurementUnit } from '../../utils/measurementUnits';
import type { SheetPieceInput } from '../printing/measurementSheetExport';

/**
 * «ورقة المقاسات» as PDF or on paper (seen-measurement-templates-task.md,
 * phase 6), one way for every button that makes it: the order's details, the
 * customer, the settings' blank sheet, and the orders list's ruler
 * (seen-order-sheet-untaxed-invoice-task.md, phase 3). The shop's template,
 * options and second language; the export code loads on the click.
 * `available`: the activity takes body measurements.
 */
export interface SheetRequest {
  kind: 'blank' | 'filled';
  values?: object | null;
  pieces?: readonly SheetPieceInput[];
  customerName?: string | null;
  orderNumber?: string | number | null;
  unit: MeasurementUnit;
}

export function useMeasurementSheetExport() {
  const { t } = useTranslation();
  const toast = useToast();
  const { tenantId, capabilities } = useVerticalConfig();
  const set = capabilities.body_measurements === 'womens' ? 'womens' : 'thobe';
  const { template, settings } = useMeasurementTemplate(set);
  const { groups } = useStyleOptions();
  const [busy, setBusy] = useState<'pdf' | 'print' | null>(null);

  const run = async (mode: 'pdf' | 'print', request: SheetRequest) => {
    if (!tenantId || busy) return;
    setBusy(mode);
    try {
      const { exportMeasurementSheet } = await import('../printing/measurementSheetExport');
      await exportMeasurementSheet({
        mode, set, template, groups, secondLang: settings.sheetLanguage, tenantId, ...request,
      });
    } catch {
      toast.error(t('measurement_sheet.failed'));
    } finally {
      setBusy(null);
    }
  };

  return { available: !!capabilities.body_measurements, busy, run };
}
