import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, History } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';
import { isRtlLang } from '../../lib/direction';
import { cn } from '../../lib/utils';
import { useMediaQuery } from '../../lib/useMediaQuery';
import { useElementSize } from '../../lib/useElementSize';
import { useToast } from '../../contexts/ToastContext';
import { useConfirm } from '../../contexts/ConfirmContext';
import { useMeasurementTemplate } from '../../hooks/useMeasurementTemplate';
import { missingRequired } from '../../constants/measurementTemplate';
import type { Measurements } from '../../types';
import type { MeasurementUnit } from '../../utils/measurementUnits';
import { estimateFabricMeters, fabricInputFromMeasurements, metersToYards, type FabricEstimateSettings } from '../../utils/fabricEstimate';
import { useMeasurementInputs } from '../measurements/useMeasurementInputs';
import { useRequiredMeasurements } from '../measurements/useRequiredMeasurements';
import { RetiredMeasurements, retiredWithValue } from '../measurements/RetiredMeasurements';
import { useStyleParts, type FigureStyleZones } from '../measurements/ThobeStyleZones';
import { chosenStyleGroups } from '../measurements/StyleCallouts';
import { useStylePart } from '../measurements/useStylePart';
import StylePartDialog from '../measurements/StylePartDialog';
import VisualMeasurements from '../VisualMeasurements';
import { FIT_GAP, ORDER_FIT_BAR, ORDER_FIT_CARD, OrderFitHeader } from './OrderPageHeader';
import { OrderWindow } from './form/OrderWindow';
import { inputClass, stripLabelClass } from './form/formClasses';
import { MeasureFigure, onThobe } from './measure/MeasureFigure';
import { MeasureGrid, type MeasureGridHandle } from './measure/MeasureGrid';
import { MeasureParts } from './measure/MeasureParts';
import { boardFit, calloutSides, type MeasureTab } from './measure/measureLayout';

export interface LineMeasureResult {
  /** What changed on the piece: its tailoring preferences, additions and embroidery. */
  line: Record<string, string>;
  /** The customer's measurements as saved; left out when they did not change. */
  measurements?: Measurements;
}

/**
 * A piece's «المقاسات والتفضيلات», a whole page in place of the order's (which
 * stays loaded under it) -- seen-order-flow-customer-first-task.md, phase 4 --
 * and, since seen-quick-start-and-no-scroll-order-task.md (phase 4), one
 * screen: the page is the window's height and nothing in it scrolls.
 *
 *  - From 900px, two columns between the top line and the bar: the drawing,
 *    as tall as the room (MeasureFigure), and a 430px panel -- the
 *    measurements as a grid (MeasureGrid), «تفضيلات هذي القطعة» (MeasureParts),
 *    then «إضافات أخرى» and «التطريز».
 *  - Under 900px, the same parts as tabs: «المقاسات», «التفضيلات», «إضافات».
 *  - The shop's «رسومي» view (each measurement typed on the thobe) stays where
 *    its thobe fits (727px of height); under that the measurements go to the
 *    panel and the thobe stays for the preferences. The shop's setting is read,
 *    never written.
 *  - The measurements are the customer's (a change is saved on the customer);
 *    the preferences are this piece's. «موافق» gives the piece its choices and
 *    goes back to the order; «إلغاء» after a change asks once.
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
  const [saving, setSaving] = useState(false);
  const [window_, setWindow] = useState<'all' | 'retired' | null>(null);
  const [marked, setMarked] = useState(false);

  const changed: Record<string, string> = {};
  for (const [key, value] of Object.entries(draft)) {
    if (typeof value === 'string' && value !== (line[key] ?? '')) changed[key] = value;
  }
  const measurementsChanged = showMeasurements && JSON.stringify(measurements) !== JSON.stringify(customer.measurements || {});
  const dirty = measurementsChanged || Object.keys(changed).length > 0;
  const setStyle = (key: string, value: string) => setDraft((d) => ({ ...d, [key]: value }));

  const dress = set === 'womens';
  const { template, settings } = useMeasurementTemplate(dress ? 'womens' : 'thobe');
  const inputs = useMeasurementInputs({ template, values: measurements, onChange: setMeasurements, measurementUnit });
  const styleState = useStyleParts(draft);
  const stylePart = useStylePart();
  const zones: FigureStyleZones | undefined = showStyles && styleState.parts.length > 0
    ? { ...styleState, values: draft, active: stylePart.active, panelId, onPick: stylePart.open, markRef: stylePart.markRef }
    : undefined;

  // The window: two columns from 900px, tabs under it; a short phone gets a third column of measurements.
  const wide = useMediaQuery('(min-width: 900px)');
  const roomy = useMediaQuery('(min-width: 700px)');
  const tall = useMediaQuery('(min-height: 700px)');
  const low = !useMediaQuery('(min-height: 681px)');
  const cols = wide ? 3 : roomy ? 4 : tall ? 2 : 3;
  const tabs: MeasureTab[] = [
    ...(showMeasurements ? ['measures' as const] : []),
    ...(zones || (dress && showMeasurements) ? ['figure' as const] : []),
    ...(showStyles ? ['extras' as const] : []),
  ];
  const [tab, setTab] = useState<MeasureTab>(tabs[0] ?? 'figure');
  const open = (name: MeasureTab) => wide || tab === name;

  // The shop's «رسومي» view, where its thobe fits the room left for the drawing.
  // Its room is the drawing's card (which nothing drawn in it changes), less the card's 12px on each side.
  const stage = useRef<HTMLDivElement>(null);
  const box = useElementSize(stage, undefined, true);
  const card = useRef<HTMLElement>(null);
  const cardBox = useElementSize(card, undefined, true);
  const view = settings.enabledViews.includes(settings.defaultView) ? settings.defaultView : settings.enabledViews[0];
  const chosen = zones ? chosenStyleGroups(zones) : [];
  const board = showMeasurements && !dress && wide && view === 'figure' ? boardFit({ w: cardBox.w - 24, h: cardBox.h - 24 }, calloutSides(chosen)) : null;
  const gridFields = board ? inputs.entered.filter((f) => !onThobe(f)) : inputs.entered;
  const grid = useRef<MeasureGridHandle>(null);

  const missing = useMemo(
    () => (marked ? new Set(missingRequired(template, measurements).map((f) => f.key)) : undefined),
    [marked, template, measurements],
  );
  const retired = showMeasurements ? retiredWithValue(template, measurements).length : 0;
  const activeField = inputs.active ? inputs.fieldOf[inputs.active] : null;

  const meters = showMeasurements && !dress
    ? estimateFabricMeters(fabricInputFromMeasurements(measurements, fabricWidthCm), fabricEstimateSettings)
    : undefined;

  const showField = (key: string) => {
    if (showMeasurements) setTab('measures');
    if (board && inputs.fieldOf[key] && onThobe(inputs.fieldOf[key])) { inputs.setActive(key); inputs.inputs.current[key]?.focus(); return; }
    grid.current?.show(key);
  };

  const done = async () => {
    if (saving) return;
    if (measurementsChanged) {
      // The shop's required measurements stop the save, by name (seen-measurement-templates-task.md): the first one is opened and marked.
      if (!required.ok(measurements)) {
        setMarked(true);
        const first = missingRequired(template, measurements)[0];
        if (first) showField(first.key);
        return;
      }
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
  // Esc goes back a step, as «إلغاء» does; an open window takes it first (it closes itself).
  const onEscape = useRef(cancel);
  useEffect(() => { onEscape.current = cancel; });
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      void onEscape.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const tabName: Record<MeasureTab, string> = {
    measures: t('orders.fit.tab_measures'),
    figure: t(zones ? 'orders.fit.tab_prefs' : 'orders.fit.tab_drawing'),
    extras: t('orders.fit.tab_extras'),
  };
  const extra = (key: 'additions' | 'embroidery', label: string, placeholder: string) => (
    <div className="min-w-0">
      <label htmlFor={`${panelId}-${key}`} className={cn(stripLabelClass, 'mb-1')}>{label}</label>
      <input id={`${panelId}-${key}`} value={String(draft[key] ?? '')} onChange={(e) => setStyle(key, e.target.value)}
        placeholder={placeholder} className={cn(inputClass, 'h-12 py-0')} />
    </div>
  );

  return (
    <section aria-label={title} data-order-line-page className={cn('flex min-h-0 w-full flex-1 flex-col text-start', FIT_GAP)} dir={isRtlLang(i18n.language) ? 'rtl' : 'ltr'}>
      <OrderFitHeader title={title} sub={customer.name} backLabel={t('orders.back_to_order')} onBack={cancel}>
        {retired > 0 && (
          <button type="button" onClick={() => setWindow('retired')} aria-haspopup="dialog" data-measure-retired=""
            className="inline-flex min-h-12 shrink-0 items-center gap-1.5 rounded-xl border border-border bg-surface px-3 text-sm font-bold text-content hover:border-brand">
            <History size={18} aria-hidden="true" />
            <span className="max-[639px]:hidden">{t('orders.fit.retired', { count: retired })}</span>
            <span className="min-[640px]:hidden" aria-hidden="true">{retired}</span>
          </button>
        )}
      </OrderFitHeader>

      {!wide && tabs.length > 1 && (
        <div role="group" aria-label={t('orders.fit.measure_tabs_label')} data-measure-tabs=""
          className={cn(ORDER_FIT_CARD, 'grid shrink-0 overflow-hidden')} style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
          {tabs.map((name) => (
            <button key={name} type="button" data-tab={name} aria-pressed={tab === name} onClick={() => setTab(name)}
              className={cn('h-12 truncate rounded-none! px-2 text-sm font-extrabold', tab === name ? 'bg-brand/10 text-brand' : 'text-content-muted hover:text-content')}>
              {tabName[name]}
            </button>
          ))}
        </div>
      )}

      <div className={cn('grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)]', FIT_GAP, wide && 'grid-cols-[minmax(0,1fr)_26.875rem]')}>
        <section ref={card} aria-label={t('orders.fit.drawing_label')} data-measure-figure="" hidden={!wide && tab !== 'figure'}
          className={cn(ORDER_FIT_CARD, 'flex min-h-0 min-w-0 flex-col gap-1.5 p-2 min-[900px]:p-3')}>
          <MeasureFigure stageRef={stage} box={box} kind={dress ? 'dress' : 'thobe'} zones={zones} values={draft}
            inputs={showMeasurements ? inputs : undefined} measurementUnit={measurementUnit} board={board} missing={missing}
            strip={wide ? 'line' : 'all'} onAll={() => setWindow('all')} onPickField={showField} />
        </section>

        <div data-measure-panel="" hidden={!wide && tab === 'figure'}
          className={cn(ORDER_FIT_CARD, 'flex min-h-0 min-w-0 flex-col gap-2.5 overflow-hidden p-2.5 min-[900px]:p-3')}>
          {showMeasurements && (
            <section aria-label={t('measurements.title')} data-measure-fields="" hidden={!open('measures')} className="flex min-h-0 flex-1 flex-col gap-2">
              {board && (
                <div role="status" aria-live="polite" data-measure-on-drawing="" className="shrink-0 space-y-1 rounded-xl bg-surface-muted/60 p-2.5">
                  <p className="m-0 text-sm font-bold text-content-muted">{t('orders.fit.on_drawing')}</p>
                  {zones && <p className="m-0 text-sm font-bold text-brand">{t('measurements.style_tap.hint')}</p>}
                  {activeField && onThobe(activeField) && activeField.kind === 'builtin' && (
                    <p className="m-0 text-sm text-content">{t(`measurements.part_hint.${activeField.key}`, '')}</p>
                  )}
                </div>
              )}
              <MeasureGrid ref={grid} inputs={inputs} fields={gridFields} noteFields={inputs.entered} measurementUnit={measurementUnit}
                cols={cols} numbered={dress} invalid={missing} className="min-h-0 flex-1" />
            </section>
          )}
          {zones && wide && <MeasureParts zones={zones} onAll={() => setWindow('all')} compact={low} />}
          {showStyles && (
            <div data-order-line-styles="" hidden={!open('extras')} className={cn('grid shrink-0 gap-2', wide && 'grid-cols-2', !showMeasurements && wide && 'mt-auto')}>
              {extra('additions', t('orders.other_additions'), t('orders.other_additions_placeholder'))}
              {extra('embroidery', t('orders.embroidery_label'), t('orders.embroidery_placeholder'))}
            </div>
          )}
        </div>
      </div>

      <div data-order-actions className={ORDER_FIT_BAR}>
        <p role="status" data-measure-fabric="" className="m-0 min-w-0 flex-1 truncate text-sm font-bold text-content-muted"
          title={meters == null ? (meters === null ? t('measurements.fabric_estimate_missing') : undefined) : t('measurements.fabric_estimate_line', { meters: meters.toFixed(2), yards: metersToYards(meters).toFixed(2) })}>
          {meters === undefined ? '' : meters === null ? t('orders.fit.fabric_est_none') : t('orders.fit.fabric_est', { meters: meters.toFixed(2) })}
        </p>
        <button type="button" onClick={cancel} className="min-h-12 shrink-0 rounded-xl px-4 text-base font-bold text-content-muted hover:bg-surface-muted hover:text-content main-640:px-6">
          {t('common.cancel')}
        </button>
        <button type="button" onClick={done} disabled={saving}
          className="inline-flex min-h-12 shrink-0 items-center gap-2 rounded-xl bg-brand px-6 text-base font-bold text-white shadow-lg shadow-brand/20 hover:bg-brand/90 disabled:opacity-50 main-640:px-10">
          <Check size={18} aria-hidden="true" />
          {saving ? t('common.saving') : t('orders.line_page.ok')}
        </button>
      </div>

      {zones && stylePart.active && (
        <StylePartDialog id={panelId} part={stylePart.active} values={draft} onChange={setStyle} onClose={stylePart.close} />
      )}
      {showStyles && (
        <OrderWindow open={window_ === 'all'} onClose={() => setWindow(null)} title={t('orders.line_page.prefs')} name="all-prefs" wide>
          <VisualMeasurements values={draft} onChange={setStyle} />
        </OrderWindow>
      )}
      <OrderWindow open={window_ === 'retired'} onClose={() => setWindow(null)} title={t('measurements.retired_title')} name="retired">
        <RetiredMeasurements template={template} values={measurements} measurementUnit={measurementUnit} />
      </OrderWindow>
    </section>
  );
}

export default OrderLineMeasurePage;
