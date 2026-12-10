import { MeasureGuardProvider } from '../measurements/guard/MeasureGuard';
import { useMeasureGuard } from '../measurements/guard/useMeasureGuard';
import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, History, Mic } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';
import { isRtlLang } from '../../lib/direction';
import { cn } from '../../lib/utils';
import { useMediaQuery } from '../../lib/useMediaQuery';
import { useToast } from '../../contexts/ToastContext';
import { useConfirm } from '../../contexts/ConfirmContext';
import { useMeasurementTemplate } from '../../hooks/useMeasurementTemplate';
import { useVerticalConfig } from '../../hooks/useVerticalConfig';
import { isSpeechRecognitionSupported } from '../../hooks/useSpeechRecognition';
import { missingRequired, TEMPLATE_VIEWS, type TemplateView } from '../../constants/measurementTemplate';
import type { Measurements } from '../../types';
import type { MeasurementUnit } from '../../utils/measurementUnits';
import { estimateFabricMeters, fabricInputFromMeasurements, metersToYards, type FabricEstimateSettings } from '../../utils/fabricEstimate';
import { CompactMeasurements } from '../measurements/compact/CompactMeasurements';
import { MeasureViewTabs, VIEW_LABEL_KEY } from '../measurements/compact/MeasureViewTabs';
import { MakeDefaultView } from '../measurements/MakeDefaultView';
import { useRequiredMeasurements } from '../measurements/useRequiredMeasurements';
import { RetiredMeasurements, retiredWithValue } from '../measurements/RetiredMeasurements';
import { useStyleParts, type FigureStyleZones } from '../measurements/ThobeStyleZones';
import { useStylePart } from '../measurements/useStylePart';
import StylePartDialog from '../measurements/StylePartDialog';
import VisualMeasurements from '../VisualMeasurements';
import VoiceMeasurementWizard from '../VoiceMeasurementWizard';
import { FIT_GAP, ORDER_FIT_BAR, ORDER_FIT_CARD, OrderFitHeader } from './OrderPageHeader';
import { OrderWindow } from './form/OrderWindow';
import { inputClass, stripLabelClass } from './form/formClasses';
import { PrefsStage } from './measure/PrefsStage';

/** The piece page's parts under 900px: one tab each. */
type MeasureTab = 'measures' | 'figure' | 'extras';

export interface LineMeasureResult {
  /** What changed on the piece: its tailoring preferences, additions and embroidery. */
  line: Record<string, string>;
  /** The customer's measurements as saved; left out when they did not change. */
  measurements?: Measurements;
}

/**
 * A piece's «المقاسات والتفضيلات», a whole page in place of the order's (which
 * stays loaded under it) -- seen-order-flow-customer-first-task.md, phase 4.
 *
 * seen-piece-measure-fit-screen-task.md: the page is the window's height and
 * nothing on it scrolls -- not the page, not a box in it. It replaces «the
 * view scrolls inside its box» of seen-piece-measure-views-restore-task.md;
 * the shop's three views, its default and «اجعله الافتراضي» stay.
 *
 *  - One top line: the way back, the piece and the customer, the views'
 *    switch, «اجعله الافتراضي» and the voice icon. Under 900px the switch is a
 *    line of its own (on a short phone it shares the top line), then the tabs.
 *  - «رسومي» from 900px (the update of 8 December): no side column. The
 *    measurements' box is the page's width, the chosen preferences are cards
 *    around the same thobe the measurements are typed on, and «إضافات
 *    وتطريز» is a button in the box's top line (CompactMeasurements: around).
 *  - The other two views from 900px, two columns between the top line and the bar: the
 *    measurements in the view's compact arrangement (CompactMeasurements: all
 *    of them on screen, nine at a time only when a room cannot hold them), and
 *    a side column -- the piece's thobe with what is chosen on both its sides
 *    and an arrow to each one's place (PrefsStage), then «إضافات أخرى» and
 *    «التطريز» side by side.
 *  - Under 900px, the same parts as tabs: «المقاسات», «التفضيلات», «إضافات».
 *  - A measurement's note is behind an icon beside its field (question 1).
 *  - The measurements are the customer's (a change is saved on the customer);
 *    the preferences are this piece's. «موافق» gives the piece its choices and
 *    goes back to the order; «إلغاء» after a change asks once. A required
 *    measurement left empty stops «موافق» and is marked.
 *  - Women's tailoring: the same page, its views with the dress, and no parts.
 *
 * The customer's page keeps its own views untouched (MeasurementSelector).
 */
export function OrderLineMeasurePage({
  title, piece, customer, line, set, showMeasurements, showStyles, measurementUnit, fabricEstimateSettings, fabricWidthCm, onDone, onCancel,
}: {
  title: string;
  /** The piece's own name, for the top line («ثوب 1»); left out: the page's title. */
  piece?: string;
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
  const [window_, setWindow] = useState<'all' | 'retired' | 'voice' | null>(null);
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
  const low = useMediaQuery('(max-height: 700px)', false);
  const tabs: MeasureTab[] = [
    ...(showMeasurements ? ['measures' as const] : []),
    ...(zones ? ['figure' as const] : []),
    ...(showStyles ? ['extras' as const] : []),
  ];
  const [tab, setTab] = useState<MeasureTab>(tabs[0] ?? 'figure');
  const open = (name: MeasureTab) => wide || tab === name;

  // The view the measurements are shown in: the shop's default until another is picked here (it lasts until the page closes).
  const { tenantId } = useVerticalConfig();
  const offered = settings.enabledViews.filter((v) => TEMPLATE_VIEWS.includes(v));
  const [chosen, setChosen] = useState<TemplateView | null>(null);
  const view: TemplateView = chosen && offered.includes(chosen) ? chosen : offered.includes(settings.defaultView) ? settings.defaultView : offered[0] ?? 'data_drawing';
  // «رسومي» on a computer: the preferences are around the measurements' own thobe, and the side column is not there.
  const around = wide && view === 'figure' && showMeasurements && showStyles;
  const voice = showMeasurements && !dress && isSpeechRecognitionSupported();
  // Under 900px the voice icon sits at the end of the tabs' line; with no such line, on the switch's.
  const tabsLine = !wide && tabs.length > 1;
  // A short phone has no line to spare for the views (a line less is a measurement's row less, and
  // ten measurements would then be shown in two goes): the switch shares the top line with the piece's name.
  const switchOnTop = wide || low;
  const viewSwitch = showMeasurements && offered.length > 1 && (
    <MeasureViewTabs views={offered} view={view} defaultView={settings.defaultView} onView={setChosen} narrow={!wide} tight={!wide && switchOnTop} className={switchOnTop ? 'shrink-0' : 'flex-1'} />
  );
  const voiceButton = voice && (
    <button type="button" onClick={() => setWindow('voice')} aria-label={t('measurements.voice_fill_button')} title={t('measurements.voice_fill_button')} data-measure-voice=""
      className="grid size-12 shrink-0 place-items-center rounded-xl border border-brand/30 bg-brand/5 text-brand hover:bg-brand/10">
      <Mic size={20} aria-hidden="true" />
    </button>
  );

  const missing = useMemo(
    () => (marked ? new Set(missingRequired(template, measurements).map((f) => f.key)) : undefined),
    [marked, template, measurements],
  );
  const retired = showMeasurements ? retiredWithValue(template, measurements).length : 0;

  const meters = showMeasurements && !dress
    ? estimateFabricMeters(fabricInputFromMeasurements(measurements, fabricWidthCm), fabricEstimateSettings)
    : undefined;

  // A required measurement left empty: its field is marked, and the first one is gone to.
  const page = useRef<HTMLElement>(null);
  const [goToMissing, setGoToMissing] = useState(false);
  useEffect(() => {
    if (!goToMissing) return;
    setGoToMissing(false);
    // The measurements show the first marked one themselves when it is on another of their pages (CompactMeasurements).
    // A field marked for a warning (seen-measure-guard-task.md) is not an empty one: it has a number.
    page.current?.querySelector<HTMLInputElement>('[data-measure-fields] input[aria-invalid="true"]:not([aria-describedby^="guard-why-"])')?.focus();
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
      // Then the unusual ones are asked about, once, in one window; confirmed, they are saved as they are (seen-measure-guard-task.md).
      if (guard.ask()) { setTab('measures'); return; }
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

  const guard = useMeasureGuard({
    set, values: measurements, saved: customer.measurements || {}, unit: measurementUnit,
    onChange: setMeasurements as (v: never) => void, onConfirm: () => void done(),
  });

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

  const extras = (
    <>
      {extra('additions', t('orders.other_additions'), t('orders.other_additions_placeholder'))}
      {extra('embroidery', t('orders.embroidery_label'), t('orders.embroidery_placeholder'))}
    </>
  );

  return (
    <MeasureGuardProvider guard={guard}>
    <section ref={page} aria-label={title} data-order-line-page className={cn('flex min-h-0 w-full flex-1 flex-col text-start', FIT_GAP)} dir={isRtlLang(i18n.language) ? 'rtl' : 'ltr'}>
      <OrderFitHeader title={piece ?? title} sub={switchOnTop && !wide ? undefined : customer.name} backLabel={t('orders.back_to_order')} onBack={cancel}>
        {retired > 0 && (
          <button type="button" onClick={() => setWindow('retired')} aria-haspopup="dialog" data-measure-retired=""
            className="inline-flex min-h-12 shrink-0 items-center gap-1.5 rounded-xl border border-border bg-surface px-3 text-sm font-bold text-content hover:border-brand">
            <History size={18} aria-hidden="true" />
            <span className="max-[1199px]:hidden">{t('orders.fit.retired', { count: retired })}</span>
            <span className="min-[1200px]:hidden" aria-hidden="true">{retired}</span>
          </button>
        )}
        {switchOnTop && viewSwitch}
        {wide && viewSwitch && !!tenantId && (
          <MakeDefaultView view={view} label={t(VIEW_LABEL_KEY[view])} tenantId={tenantId} setKey={dress ? 'womens' : 'thobe'} settings={settings} />
        )}
        {(wide || (low && !tabsLine)) && voiceButton}
      </OrderFitHeader>

      {!switchOnTop && (viewSwitch || (voiceButton && !tabsLine)) && tab === 'measures' && (
        <div data-measure-switch-line="" className="flex shrink-0 items-center gap-2">
          {viewSwitch}
          {!tabsLine && voiceButton}
        </div>
      )}

      {tabsLine && (
        <div className="flex shrink-0 items-center gap-2">
          <div role="group" aria-label={t('orders.fit.measure_tabs_label')} data-measure-tabs=""
            className={cn(ORDER_FIT_CARD, 'grid min-w-0 flex-1 overflow-hidden')} style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
            {tabs.map((name) => (
              <button key={name} type="button" data-tab={name} aria-pressed={tab === name} onClick={() => setTab(name)}
                className={cn('h-12 truncate rounded-none! px-2 text-sm font-extrabold', tab === name ? 'bg-brand/10 text-brand' : 'text-content-muted hover:text-content')}>
                {tabName[name]}
              </button>
            ))}
          </div>
          {voiceButton}
        </div>
      )}

      <div className={cn('grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)]', FIT_GAP, wide && showStyles && showMeasurements && !around && 'grid-cols-[minmax(0,1fr)_clamp(380px,32vw,480px)]')}>
        {showMeasurements && (
          <section aria-label={t('measurements.title')} data-measure-fields="" data-layout-column="" hidden={!open('measures')}
            className={cn(ORDER_FIT_CARD, 'min-h-0 min-w-0 overflow-hidden p-2 min-[900px]:p-3')}>
            <CompactMeasurements dress={dress} template={template} view={view} values={measurements} onChange={setMeasurements}
              measurementUnit={measurementUnit} invalid={missing}
              // The parts' own buttons are the side column's; with no side column they are the thobe's here.
              styleZones={zones ? (around ? zones : { ...zones, markRef: undefined }) : undefined}
              around={around ? { onAll: () => setWindow('all'), extras, extrasFilled: !!(String(draft.additions ?? '').trim() || String(draft.embroidery ?? '').trim()) } : undefined} />
          </section>
        )}

        {showStyles && !around && (
          <div data-measure-panel="" data-layout-column="" hidden={!wide && tab === 'measures'}
            className={cn(ORDER_FIT_CARD, 'flex min-h-0 min-w-0 flex-col gap-2 overflow-hidden p-2.5 min-[900px]:p-3')}>
            {zones && (
              <div data-measure-prefs="" hidden={!open('figure')} className="flex min-h-0 flex-1 flex-col gap-1.5">
                <PrefsStage zones={zones} onAll={() => setWindow('all')} />
              </div>
            )}
            <div data-order-line-styles="" hidden={!open('extras')} className="grid shrink-0 gap-2 min-[900px]:grid-cols-2">{extras}</div>
          </div>
        )}
      </div>

      <div data-order-actions className={ORDER_FIT_BAR}>
        <p role="status" data-measure-fabric="" className="m-0 min-w-0 flex-1 truncate text-sm font-bold text-content-muted"
          title={meters == null ? (meters === null ? t('measurements.fabric_estimate_missing') : undefined) : t('measurements.fabric_estimate_line', { meters: meters.toFixed(2), yards: metersToYards(meters).toFixed(2) })}>
          {/* A narrow phone has no room for the whole label: the short one, the number never cut. */}
          <span className="max-[399px]:hidden">{meters === undefined ? '' : meters === null ? t('orders.fit.fabric_est_none') : t('orders.fit.fabric_est', { meters: meters.toFixed(2) })}</span>
          <span className="min-[400px]:hidden">{meters == null ? '' : t('orders.fit.fabric_short', { meters: meters.toFixed(2) })}</span>
        </p>
        <button type="button" onClick={cancel} className="min-h-12 shrink-0 rounded-xl px-4 text-base font-bold text-content-muted hover:bg-surface-muted hover:text-content main-640:px-6">
          {t('common.cancel')}
        </button>
        <button type="button" onClick={() => void done()} disabled={saving}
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
      {window_ === 'voice' && (
        <VoiceMeasurementWizard values={measurements} onChange={setMeasurements} onClose={() => setWindow(null)} measurementUnit={measurementUnit} includeAdvanced />
      )}
      <OrderWindow open={window_ === 'retired'} onClose={() => setWindow(null)} title={t('measurements.retired_title')} name="retired">
        <RetiredMeasurements template={template} values={measurements} measurementUnit={measurementUnit} />
      </OrderWindow>
    </section>
    </MeasureGuardProvider>
  );
}

export default OrderLineMeasurePage;
