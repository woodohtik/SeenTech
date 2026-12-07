import React, { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, LayoutGrid } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';
import { isRtlLang } from '../../lib/direction';
import { useToast } from '../../contexts/ToastContext';
import { useConfirm } from '../../contexts/ConfirmContext';
import { useMeasurementTemplate } from '../../hooks/useMeasurementTemplate';
import type { Measurements } from '../../types';
import type { MeasurementUnit } from '../../utils/measurementUnits';
import type { FabricEstimateSettings } from '../../utils/fabricEstimate';
import { MeasurementSelector } from '../measurements/MeasurementSelector';
import { useRequiredMeasurements } from '../measurements/useRequiredMeasurements';
import { useStyleParts, type FigureStyleZones } from '../measurements/ThobeStyleZones';
import { useStylePart } from '../measurements/useStylePart';
import StylePartDialog from '../measurements/StylePartDialog';
import StyleFigurePicker from '../measurements/StyleFigurePicker';
import { StylePrefsStrip } from '../measurements/StyleCallouts';
import VisualMeasurements from '../VisualMeasurements';
import { ORDER_CARD, ORDER_SAVE_BAR, OrderStepHeader } from './OrderPageHeader';
import { inputClass, sectionLabelClass, smallLabelClass } from './form/formClasses';

export interface LineMeasureResult {
  /** What changed on the piece: its tailoring preferences, additions and embroidery. */
  line: Record<string, string>;
  /** The customer's measurements as saved; left out when they did not change. */
  measurements?: Measurements;
}

/**
 * seen-order-flow-customer-first-task.md, phase 4: a piece's «المقاسات
 * والتفضيلات», a whole page in place of the order's (which stays loaded
 * under it).
 *
 *  - The measurements are the customer's (question 1): filled in, and a
 *    change is saved on the customer as the order page used to save it.
 *  - The preferences are this piece's: they start from what the order gave
 *    the piece (the customer's saved ones), and the thobe is drawn as chosen.
 *    Pressing a part of the thobe opens its window (StylePartDialog).
 *  - «موافق» gives the piece its choices and goes back to the order;
 *    «إلغاء» after a change asks once, then goes back with nothing saved
 *    (question 7).
 *  - Women's tailoring: the same page with its own drawing, and no parts.
 */
export function OrderLineMeasurePage({
  title, customer, line, set, showMeasurements, showStyles, measurementUnit, fabricEstimateSettings, fabricWidthCm, onDone, onCancel,
}: {
  title: string;
  customer: { id: string; name: string; measurements?: Measurements | null };
  /** The piece as the order has it now. */
  line: Record<string, unknown>;
  set: string | null | undefined;
  /** The activity takes body measurements, and this staff member may see them. */
  showMeasurements: boolean;
  /** The thobe's tailoring preferences (men's tailoring). */
  showStyles: boolean;
  measurementUnit: MeasurementUnit;
  fabricEstimateSettings: FabricEstimateSettings;
  fabricWidthCm?: number | null;
  onDone: (result: LineMeasureResult) => void;
  onCancel: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { error: toastError, success: toastSuccess } = useToast();
  const { confirm } = useConfirm();
  const required = useRequiredMeasurements(set);
  const panelId = useId();
  const [draft, setDraft] = useState<Record<string, unknown>>(() => ({ ...line }));
  const [measurements, setMeasurements] = useState<Measurements>(() => ({ ...(customer.measurements || {}) }));
  const [all, setAll] = useState(false);
  const [saving, setSaving] = useState(false);

  const changed: Record<string, string> = {};
  for (const [key, value] of Object.entries(draft)) {
    if (typeof value === 'string' && value !== (line[key] ?? '')) changed[key] = value;
  }
  const measurementsChanged = showMeasurements && JSON.stringify(measurements) !== JSON.stringify(customer.measurements || {});
  const dirty = measurementsChanged || Object.keys(changed).length > 0;
  const setStyle = (key: string, value: string) => setDraft((d) => ({ ...d, [key]: value }));

  // A shop that shows the data view only has no drawing to press, and so does a
  // page without measurements: the piece brings its own small thobe.
  const { settings } = useMeasurementTemplate(set === 'womens' ? 'womens' : 'thobe');
  const ownFigure = !showMeasurements || settings.enabledViews.every((v) => v === 'data');
  const styleState = useStyleParts(draft);
  const stylePart = useStylePart();
  const zones: FigureStyleZones | undefined = showStyles && !ownFigure
    ? { ...styleState, values: draft, active: stylePart.active, panelId, onPick: stylePart.open, markRef: stylePart.markRef }
    : undefined;

  const done = async () => {
    if (saving) return;
    if (measurementsChanged) {
      // The shop's required measurements stop the save, by name (seen-measurement-templates-task.md).
      if (!required.ok(measurements)) return;
      setSaving(true);
      try {
        // Allowed to whoever may create an order; it changes the measurements only (seen-permissions-fix-task.md, phase 3).
        const { error } = await supabase.rpc('save_customer_measurements', { p_customer_id: customer.id, p_measurements: measurements });
        if (error) throw error;
        toastSuccess(t('orders.measurements_updated_success'));
      } catch (err) {
        console.error(err);
        toastError(t('orders.measurements_update_failed'));
        setSaving(false);
        return;
      }
    }
    onDone({ line: changed, measurements: measurementsChanged ? measurements : undefined });
  };

  const cancel = async () => {
    if (dirty && !(await confirm(t('orders.line_page.discard_confirm')))) return;
    onCancel();
  };

  return (
    <section aria-label={title} data-order-line-page className="w-full text-start [&_*]:scroll-mb-28" dir={isRtlLang(i18n.language) ? 'rtl' : 'ltr'}>
      <OrderStepHeader title={title} subtitle={customer.name} backLabel={t('orders.back_to_order')} onBack={cancel} />

      <div className={`${ORDER_CARD} space-y-5`}>
        <div>
          <h3 className={sectionLabelClass}>{t(showStyles ? 'orders.line_page.heading' : 'orders.line_page.heading_measurements')}</h3>
          {zones && <p className="m-0 mt-1 text-sm font-bold text-brand">{t('measurements.style_tap.hint')}</p>}
        </div>

        {showMeasurements && (
          <MeasurementSelector set={set}
            values={measurements}
            onChange={setMeasurements}
            measurementUnit={measurementUnit}
            fabricEstimate={{ settings: fabricEstimateSettings, fabricWidthCm }}
            styleZones={zones}
          />
        )}

        {showStyles && (
          <div className="space-y-4 border-t border-border pt-4" data-order-line-styles>
            {zones ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className={sectionLabelClass}>{t('orders.line_page.prefs')}</h4>
                  <button type="button" onClick={() => setAll((a) => !a)} aria-pressed={all}
                    className="min-h-11 inline-flex items-center gap-2 px-3 rounded-xl border border-border bg-surface text-sm font-bold text-content hover:border-brand">
                    <LayoutGrid size={18} aria-hidden="true" />
                    {t(all ? 'orders.line_page.hide_all' : 'measurements.style_tap.show_all')}
                  </button>
                </div>
                <StylePrefsStrip zones={zones} hint={false} />
                {all && <VisualMeasurements values={draft} onChange={setStyle} />}
              </>
            ) : (
              <StyleFigurePicker values={draft} onChange={setStyle} heading={<h4 className={sectionLabelClass}>{t('orders.line_page.prefs')}</h4>} />
            )}
            <div className="grid grid-cols-1 main-720:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label htmlFor={`${panelId}-additions`} className={smallLabelClass}>{t('orders.other_additions')}</label>
                <input id={`${panelId}-additions`} value={String(draft.additions ?? '')} onChange={(e) => setStyle('additions', e.target.value)}
                  placeholder={t('orders.other_additions_placeholder')} className={inputClass} />
              </div>
              <div className="space-y-1">
                <label htmlFor={`${panelId}-embroidery`} className={smallLabelClass}>{t('orders.embroidery_label')}</label>
                <input id={`${panelId}-embroidery`} value={String(draft.embroidery ?? '')} onChange={(e) => setStyle('embroidery', e.target.value)}
                  placeholder={t('orders.embroidery_placeholder')} className={inputClass} />
              </div>
            </div>
          </div>
        )}
      </div>

      <div data-order-actions className={ORDER_SAVE_BAR}>
        <div />
        <div className="flex gap-3">
          <button type="button" onClick={cancel} className="min-h-11 px-6 main-640:px-8 text-content-muted font-bold hover:text-content text-sm main-640:text-base rounded-xl hover:bg-surface-muted">
            {t('common.cancel')}
          </button>
          <button type="button" onClick={done} disabled={saving}
            className="min-h-11 inline-flex items-center gap-2 bg-brand text-white px-8 main-640:px-12 rounded-xl font-bold hover:bg-brand/90 shadow-lg shadow-brand/20 disabled:opacity-50 text-sm main-640:text-base">
            <Check size={18} aria-hidden="true" />
            {saving ? t('common.saving') : t('orders.line_page.ok')}
          </button>
        </div>
      </div>

      {zones && stylePart.active && (
        <StylePartDialog id={panelId} part={stylePart.active} values={draft} onChange={setStyle} onClose={stylePart.close} />
      )}
    </section>
  );
}

export default OrderLineMeasurePage;
