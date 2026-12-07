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
import { missingRequired, type TemplateView } from '../../constants/measurementTemplate';
import type { Measurements } from '../../types';
import type { MeasurementUnit } from '../../utils/measurementUnits';
import { estimateFabricMeters, fabricInputFromMeasurements, metersToYards, type FabricEstimateSettings } from '../../utils/fabricEstimate';
import { MeasurementSelector } from '../measurements/MeasurementSelector';
import { useRequiredMeasurements } from '../measurements/useRequiredMeasurements';
import { RetiredMeasurements, retiredWithValue } from '../measurements/RetiredMeasurements';
import { useStyleParts, type FigureStyleZones } from '../measurements/ThobeStyleZones';
import { StylePrefsStrip } from '../measurements/StyleCallouts';
import { useStylePart } from '../measurements/useStylePart';
import StylePartDialog from '../measurements/StylePartDialog';
import VisualMeasurements from '../VisualMeasurements';
import { FIT_GAP, ORDER_FIT_BAR, ORDER_FIT_CARD, OrderFitHeader } from './OrderPageHeader';
import { OrderWindow } from './form/OrderWindow';
import { inputClass, stripLabelClass } from './form/formClasses';
import { MeasureFigure } from './measure/MeasureFigure';
import { MeasureParts } from './measure/MeasureParts';
import type { MeasureTab } from './measure/measureLayout';

/**
 * Beside a view with a drawing the side column gives way, so «بيانات ورسم» keeps its three columns (760px of its own, 851px of its box)
 * down to a 1280px window; with the piece's own thobe in it («بيانات») the side column keeps its width.
 * What the «رسومي» view puts around its thobe, in px: the box's padding, the views' switch, the unit's line, the note under the thobe.
 */
const FIGURE_VIEW_REST = 232;

export interface LineMeasureResult {
  /** What changed on the piece: its tailoring preferences, additions and embroidery. */
  line: Record<string, string>;
  /** The customer's measurements as saved; left out when they did not change. */
  measurements?: Measurements;
}

/**
 * A piece's «المقاسات والتفضيلات», a whole page in place of the order's (which
 * stays loaded under it) -- seen-order-flow-customer-first-task.md, phase 4.
 * The page is the window's height (seen-quick-start-and-no-scroll-order-task.md).
 *
 * seen-piece-measure-views-restore-task.md: the measurements are the shop's
 * three views -- «بيانات», «رسومي», «بيانات ورسم» -- by the same component as
 * the customer's page (MeasurementSelector): its switch, the shop's default
 * first, «اجعله الافتراضي», and the same fields. Nothing of them is redrawn here.
 *
 *  - From 900px, two columns between the top line and the bar: the
 *    measurements (the views' switch, then the view), and a side column --
 *    «تفضيلات هذي القطعة» (a button for each part with its count, what is
 *    chosen in one line), then «إضافات أخرى» and «التطريز».
 *  - Under 900px, the same parts as tabs: «المقاسات» (with the views' switch),
 *    «التفضيلات», «إضافات».
 *  - The preferences: in «رسومي» and «بيانات ورسم» pressing a part of the
 *    view's own thobe opens its window, as on the customer's page; «بيانات»
 *    has no drawing, so the piece brings its own small thobe (MeasureFigure).
 *  - The measurements are the customer's (a change is saved on the customer);
 *    the preferences are this piece's. «موافق» gives the piece its choices and
 *    goes back to the order; «إلغاء» after a change asks once. A required
 *    measurement left empty stops «موافق» and is marked.
 *  - Women's tailoring: the same page, its views with the dress, and no parts.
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
  const styleState = useStyleParts(draft);
  const stylePart = useStylePart();
  const zones: FigureStyleZones | undefined = showStyles && styleState.parts.length > 0
    ? { ...styleState, values: draft, active: stylePart.active, panelId, onPick: stylePart.open, markRef: stylePart.markRef }
    : undefined;

  // The window: two columns from 900px, a tab each under it.
  const wide = useMediaQuery('(min-width: 900px)');
  const low = !useMediaQuery('(min-height: 681px)');
  const tabs: MeasureTab[] = [
    ...(showMeasurements ? ['measures' as const] : []),
    ...(zones ? ['figure' as const] : []),
    ...(showStyles ? ['extras' as const] : []),
  ];
  const [tab, setTab] = useState<MeasureTab>(tabs[0] ?? 'figure');
  const open = (name: MeasureTab) => wide || tab === name;

  // The view the measurements are shown in: the shop's default until the selector says which (it is switched there).
  const [told, setView] = useState<TemplateView | null>(null);
  const view = told ?? (settings.enabledViews.includes(settings.defaultView) ? settings.defaultView : settings.enabledViews[0]);
  // «بيانات» has no drawing to press, and neither has a page without measurements: the piece brings its own small thobe.
  // A phone's «التفضيلات» tab always has it. One thobe takes the presses' marks at a time.
  const ownFigure = !!zones && (!showMeasurements || view === 'data' || !wide);
  const viewZones = zones && ownFigure ? { ...zones, markRef: undefined } : zones;
  const figure = zones && ownFigure ? <MeasureFigure zones={zones} strip={wide ? 'line' : 'all'} onAll={() => setWindow('all')} /> : null;

  const missing = useMemo(
    () => (marked ? new Set(missingRequired(template, measurements).map((f) => f.key)) : undefined),
    [marked, template, measurements],
  );
  const retired = showMeasurements ? retiredWithValue(template, measurements).length : 0;
  // The measurements' box: what a view's drawing may fill while its fields scroll by (--figure-room).
  const fields = useRef<HTMLElement>(null);
  const room = useElementSize(fields, undefined, true);

  const meters = showMeasurements && !dress
    ? estimateFabricMeters(fabricInputFromMeasurements(measurements, fabricWidthCm), fabricEstimateSettings)
    : undefined;

  // A required measurement left empty: its field is marked, and the first one is gone to.
  const page = useRef<HTMLElement>(null);
  const [goToMissing, setGoToMissing] = useState(false);
  useEffect(() => {
    if (!goToMissing) return;
    setGoToMissing(false);
    const field = page.current?.querySelector<HTMLInputElement>('[data-measure-fields] input[aria-invalid="true"]');
    field?.focus();
    field?.scrollIntoView?.({ block: 'nearest' });
  }, [goToMissing]);

  const done = async () => {
    if (saving) return;
    if (measurementsChanged) {
      // The shop's required measurements stop the save, by name (seen-measurement-templates-task.md): they are marked, and the first one is gone to.
      if (!required.ok(measurements)) {
        setMarked(true);
        setTab('measures');
        setGoToMissing(true);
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
    <section ref={page} aria-label={title} data-order-line-page className={cn('flex min-h-0 w-full flex-1 flex-col text-start', FIT_GAP)} dir={isRtlLang(i18n.language) ? 'rtl' : 'ltr'}>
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

      <div className={cn('grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)]', FIT_GAP, wide && showStyles && (ownFigure ? 'grid-cols-[minmax(0,1fr)_clamp(20rem,28%,23.75rem)]' : 'grid-cols-[minmax(0,1fr)_clamp(17rem,calc(100%-863px),23.75rem)]'))}>
        {showMeasurements ? (
          <section ref={fields} aria-label={t('measurements.title')} data-measure-fields="" hidden={!open('measures')}
            className={cn(ORDER_FIT_CARD, 'min-h-0 min-w-0 overflow-y-auto overscroll-contain p-2 min-[900px]:p-3')}
            style={room.h > 0 ? ({ '--figure-room': `${Math.max(160, Math.floor(room.h) - 24)}px` } as React.CSSProperties) : undefined}>
            <MeasurementSelector set={set}
              values={measurements}
              onChange={setMeasurements}
              measurementUnit={measurementUnit}
              fabricEstimate={{ settings: fabricEstimateSettings, fabricWidthCm }}
              styleZones={viewZones}
              onView={setView}
              retired={false}
              invalid={missing}
              stickyFigure
              compactTabs={!wide}
              figureRoom={room.h > 0 ? Math.max(0, Math.floor(room.h) - FIGURE_VIEW_REST) : undefined}
            />
          </section>
        ) : wide && figure && (
          <section aria-label={t('orders.fit.drawing_label')} data-measure-figure="" className={cn(ORDER_FIT_CARD, 'flex min-h-0 min-w-0 flex-col gap-1.5 p-3')}>
            {figure}
          </section>
        )}

        {showStyles && (
          <div data-measure-panel="" hidden={!wide && tab === 'measures'}
            className={cn(ORDER_FIT_CARD, 'flex min-h-0 min-w-0 flex-col gap-2.5 overflow-hidden p-2.5 min-[900px]:p-3')}>
            {zones && (
              <div data-measure-prefs="" hidden={!open('figure')} className="flex min-h-0 flex-1 flex-col gap-2">
                {figure && (wide ? showMeasurements : true) && (
                  <div data-measure-figure="" className="flex min-h-0 flex-1 flex-col gap-1.5">{figure}</div>
                )}
                <MeasureParts zones={zones} onAll={() => setWindow('all')} compact={low && ownFigure} cols={ownFigure ? undefined : 3} />
                {!ownFigure && (
                  <>
                    <StylePrefsStrip zones={zones} hint={false} expandable={false} />
                    <p className="m-0 text-sm font-bold text-brand">{t('measurements.style_tap.hint')}</p>
                  </>
                )}
              </div>
            )}
            <div data-order-line-styles="" hidden={!open('extras')} className={cn('grid shrink-0 gap-2', wide && ownFigure && 'grid-cols-2')}>
              {extra('additions', t('orders.other_additions'), t('orders.other_additions_placeholder'))}
              {extra('embroidery', t('orders.embroidery_label'), t('orders.embroidery_placeholder'))}
            </div>
          </div>
        )}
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
