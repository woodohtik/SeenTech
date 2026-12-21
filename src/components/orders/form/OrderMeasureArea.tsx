import React, { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { History, Loader2, Mic } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { useVerticalConfig } from '../../../hooks/useVerticalConfig';
import { isSpeechRecognitionSupported } from '../../../hooks/useSpeechRecognition';
import type { MeasurementUnit } from '../../../utils/measurementUnits';
import { MeasureGuardProvider } from '../../measurements/guard/MeasureGuard';
import { MeasureTabs, MeasureWorkspace, useMeasureViews, type MeasureTab } from '../../measurements/compact/MeasureWorkspace';
import { VIEW_LABEL_KEY } from '../../measurements/compact/MeasureViewTabs';
import { MakeDefaultView } from '../../measurements/MakeDefaultView';
import { RetiredMeasurements, retiredWithValue } from '../../measurements/RetiredMeasurements';
import StylePartDialog from '../../measurements/StylePartDialog';
import { useStyleParts, type FigureStyleZones } from '../../measurements/ThobeStyleZones';
import { useStylePart } from '../../measurements/useStylePart';
import VisualMeasurements from '../../VisualMeasurements';
import VoiceMeasurementWizard from '../../VoiceMeasurementWizard';
import { FIT_GAP, type OrderTab } from '../OrderPageHeader';
import { inputClass, stripLabelClass } from './formClasses';
import { OrderWindow } from './OrderWindow';
import { AdditionsPhotos, type AdditionsPhotosProps } from './AdditionsPhotos';
import { additionsImages } from '../additionsImages';
import type { OrderMeasurements } from './useOrderMeasurements';

/**
 * The measurements and the preferences on the new order's own page (seen-order-measure-inline-task.md, phase 2 ج
 * and د): what a piece's page was (OrderLineMeasurePage), beside the order's other parts. The measurements are the
 * customer's, one set for every piece; the preferences, «إضافات أخرى» and «التطريز» are the chosen piece's, written
 * straight to it. No save of its own: «حفظ الطلب» saves both.
 *
 *  - From 900px: the pieces' line with the views, «اجعله الافتراضي» and the voice at its end, then MeasureWorkspace,
 *    which decides by this part's own room. Under 760px of it, the views' line and two tabs.
 *  - Under 900px: one part at a time, by the order's tabs («المقاسات», «التفضيلات»).
 *  - No customer yet, or theirs still being read: covered, nothing on it can be reached.
 *  - A service chosen: it has no preferences; the measurements stay.
 */
export function OrderMeasureArea({ wideWindow, tab, onTab, ready, index, line, service, onStyle, measures, showMeasurements, showStyles, set, unit, pieces, photos }: {
  /** The window is 900px or wider. */
  wideWindow: boolean;
  tab: OrderTab;
  onTab: (tab: OrderTab) => void;
  /** `none`: no customer chosen. `loading`: their measurements and preferences are being read. */
  ready: 'none' | 'loading' | 'ready';
  /** The chosen piece, as the order has it. */
  index: number;
  line: Record<string, unknown>;
  service: boolean;
  onStyle: (key: string, value: string) => void;
  measures: OrderMeasurements;
  /** The activity takes body measurements, and this staff member may see them. */
  showMeasurements: boolean;
  /** The thobe's tailoring preferences (men's tailoring). */
  showStyles: boolean;
  set: string | null | undefined;
  unit: MeasurementUnit;
  /** The pieces' buttons (OrderPieceTabs). */
  pieces: React.ReactNode;
  /** The camera in «إضافات أخرى» (seen-order-inline-customer-task.md, item 3): the chosen piece's photos, saved with it. */
  photos?: Omit<AdditionsPhotosProps, 'value'>;
}) {
  const { t } = useTranslation();
  const { tenantId } = useVerticalConfig();
  const panelId = useId();
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<'all' | 'retired' | 'voice' | null>(null);
  const dress = set === 'womens';
  const { template, settings, wide: roomForTwo, aroundRoom, view, viewSwitch } = useMeasureViews({ dress, showMeasurements, box });
  const styleState = useStyleParts(line);
  const stylePart = useStylePart();
  const styles = showStyles && !service;
  const zones: FigureStyleZones | undefined = styles && styleState.parts.length > 0
    ? { ...styleState, values: line, active: stylePart.active, panelId, onPick: stylePart.open, markRef: stylePart.markRef, onChoose: onStyle }
    : undefined;

  // «رسومي» with room around its thobe: the preferences are there, and no box beside it.
  const around = wideWindow && aroundRoom && view === 'figure' && showMeasurements && styles;
  const both = showMeasurements && showStyles && !around;
  const wide = wideWindow && (roomForTwo || !both);
  const innerTabs = wideWindow && !wide;
  const part: MeasureTab = !showMeasurements || (both && tab === 'prefs') ? 'figure' : 'measures';

  const voice = showMeasurements && !dress && isSpeechRecognitionSupported();
  const retired = showMeasurements ? retiredWithValue(template, measures.values).length : 0;
  const tools = showMeasurements && (wide || part === 'measures') && (
    <div data-measure-tools="" inert={ready !== 'ready'} className={cn('flex min-w-0 items-center gap-2 empty:hidden', wide ? 'shrink-0' : 'w-full', ready !== 'ready' && 'opacity-50')}>
      {viewSwitch}
      {wideWindow && viewSwitch && !!tenantId && (
        <MakeDefaultView view={view} label={t(VIEW_LABEL_KEY[view])} tenantId={tenantId} setKey={dress ? 'womens' : 'thobe'} settings={settings} />
      )}
      {retired > 0 && (
        <button type="button" onClick={() => setOpen('retired')} aria-haspopup="dialog" data-measure-retired="" aria-label={t('orders.fit.retired', { count: retired })} title={t('orders.fit.retired', { count: retired })}
          className="inline-flex min-h-12 shrink-0 items-center gap-1 rounded-xl border border-border bg-surface px-2.5 text-sm font-bold text-content hover:border-brand">
          <History size={18} aria-hidden="true" /> {retired}
        </button>
      )}
      {voice && (
        <button type="button" onClick={() => setOpen('voice')} aria-label={t('measurements.voice_fill_button')} title={t('measurements.voice_fill_button')} data-measure-voice=""
          className="grid size-12 shrink-0 place-items-center rounded-xl border border-brand/30 bg-brand/5 text-brand hover:bg-brand/10">
          <Mic size={20} aria-hidden="true" />
        </button>
      )}
    </div>
  );

  const shots = additionsImages(line as { attributes?: Record<string, unknown> });
  const extra = (key: 'additions' | 'embroidery', label: string, placeholder: string) => {
    const camera = key === 'additions' && photos;
    return (
      <div className="min-w-0">
        <label htmlFor={`${panelId}-${key}`} className={cn(stripLabelClass, 'mb-1')}>{label}</label>
        <div className="relative">
          <input id={`${panelId}-${key}`} value={String(line[key] ?? '')} onChange={(e) => onStyle(key, e.target.value)}
            // Room for the camera, and for the first photo beside it (the shared class's p-3 comes after a pe-* in the CSS).
            style={camera ? { paddingInlineEnd: shots.length ? '5.5rem' : '3rem' } : undefined}
            placeholder={placeholder} className={cn(inputClass, 'h-12 py-0')} />
          {camera && <AdditionsPhotos {...photos} value={shots} />}
        </div>
      </div>
    );
  };
  const extras = styles ? (
    <React.Fragment key={index}>
      {extra('additions', t('orders.other_additions'), t('orders.other_additions_placeholder'))}
      {extra('embroidery', t('orders.embroidery_label'), t('orders.embroidery_placeholder'))}
    </React.Fragment>
  ) : undefined;

  return (
    <MeasureGuardProvider guard={measures.guard}>
      <section aria-label={t(showStyles ? 'orders.line_measure.button' : 'measurements.title')} data-order-measure="" data-layout-column="" hidden={!wideWindow && tab !== 'measures' && tab !== 'prefs'}
        className={cn('flex min-h-0 min-w-0 flex-col', FIT_GAP)}>
        {(wideWindow || part === 'figure') && (
          <div className="flex shrink-0 items-center gap-2">
            {pieces}
            {wide && tools}
          </div>
        )}
        {!wide && tools}
        {innerTabs && (
          <MeasureTabs tab={part} onTab={(key) => onTab(key === 'figure' ? 'prefs' : 'measures')} label={t('orders.fit.measure_tabs_label')}
            tabs={[{ key: 'measures', name: t('orders.fit.tab_measures') }, { key: 'figure', name: t('orders.fit.tab_prefs') }]} />
        )}

        <div className="relative flex min-h-0 flex-1 flex-col">
          <div inert={ready !== 'ready'} className={cn('flex min-h-0 flex-1 flex-col', ready !== 'ready' && 'opacity-40')}>
            <MeasureWorkspace boxed boxRef={box} wide={wide} tab={part} zones={zones} onAll={() => setOpen('all')} panel={showStyles} extras={extras}
              panelNote={service ? t('orders.fit.service_no_prefs') : undefined}
              measures={showMeasurements ? { dress, template, view, values: measures.values, onChange: measures.setValues, measurementUnit: unit, invalid: measures.invalid } : undefined}
              around={around ? { extras, extrasFilled: !!(String(line.additions ?? '').trim() || String(line.embroidery ?? '').trim()) } : undefined} />
          </div>
          {ready !== 'ready' && (
            <div role="status" data-order-measure-wait="" className="absolute inset-0 grid place-items-center p-4">
              <p className="m-0 flex items-center gap-2 rounded-2xl border border-border bg-surface px-5 py-3 text-base font-extrabold text-content shadow-sm">
                {ready === 'loading' && <Loader2 size={18} className="animate-spin text-brand" aria-hidden="true" />}
                {t(ready === 'loading' ? 'common.loading' : 'orders.customer_field.pick_first')}
              </p>
            </div>
          )}
        </div>

        {zones && stylePart.active && (
          <StylePartDialog id={panelId} part={stylePart.active} values={line} onChange={onStyle} onClose={stylePart.close} />
        )}
        {styles && (
          <OrderWindow open={open === 'all'} onClose={() => setOpen(null)} title={t('orders.line_page.prefs')} name="all-prefs" wide>
            <VisualMeasurements values={line} onChange={onStyle} />
          </OrderWindow>
        )}
        {open === 'voice' && (
          <VoiceMeasurementWizard values={measures.values} onChange={measures.setValues} onClose={() => setOpen(null)} measurementUnit={unit} includeAdvanced />
        )}
        <OrderWindow open={open === 'retired'} onClose={() => setOpen(null)} title={t('measurements.retired_title')} name="retired">
          <RetiredMeasurements template={template} values={measures.values} measurementUnit={unit} />
        </OrderWindow>
      </section>
    </MeasureGuardProvider>
  );
}

export default OrderMeasureArea;
