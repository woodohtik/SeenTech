import React, { useRef, useState, type RefObject } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '../../../lib/utils';
import { useMediaQuery } from '../../../lib/useMediaQuery';
import { useElementSize, type ElementSize } from '../../../lib/useElementSize';
import { isRtlLang } from '../../../lib/direction';
import { useMeasurementTemplate } from '../../../hooks/useMeasurementTemplate';
import { TEMPLATE_VIEWS, type TemplateField, type TemplateView } from '../../../constants/measurementTemplate';
import type { Measurements } from '../../../types';
import type { MeasurementUnit } from '../../../utils/measurementUnits';
import { FIT_GAP, ORDER_FIT_CARD } from '../../orders/OrderPageHeader';
import { PrefsStage } from '../../orders/measure/PrefsStage';
import type { FigureStyleZones } from '../ThobeStyleZones';
import { CompactMeasurements } from './CompactMeasurements';
import { MeasureViewTabs } from './MeasureViewTabs';

/**
 * The measurements' and the preferences' boxes of a page that never scrolls
 * (seen-customer-page-no-scroll-task.md, phase 1): taken out of a piece's page
 * (gone: they are on the order's page, OrderMeasureArea) as they were, for the customer's page too.
 *
 *  - useMeasureViews: the shop's views, the one shown (its default until
 *    another is picked on the page) and their switch; the window's size.
 *  - MeasureTabs: under 900px, the page's parts as tabs.
 *  - MeasureWorkspace: the measurements (CompactMeasurements) and beside them
 *    the preferences on the thobe (PrefsStage) with what the page adds under
 *    them; one at a time under 900px. On a computer the preferences' box may
 *    fold to a strip (sideFold), its button in its frame.
 *
 * seen-order-measure-inline-task.md, phase 1: given a box (the new order's measurements' part), they decide by
 * its own room, not the window's: 760px and wider side by side, narrower two tabs; «رسومي» around the thobe
 * from 700px; under 400px high a short one. Without a box (the customer's page) by the window, as before.
 */

/** The box's own room: side by side from here, around the thobe from aroundMin, short under lowMax; the default view is marked from markMin. */
export const BOX = { wideMin: 760, aroundMin: 700, lowMax: 400, markMin: 1000 } as const;

/** A page's parts under 900px. */
export type MeasureTab = 'data' | 'measures' | 'figure' | 'extras' | 'details';

export function useMeasureViews({ dress, showMeasurements, box, boxSize }: {
  dress: boolean;
  showMeasurements: boolean;
  /** The element the measurements and the preferences are in: they decide by its room. */
  box?: RefObject<HTMLElement | null>;
  /** Its size, fixed (tests). */
  boxSize?: ElementSize;
}) {
  const { template, settings } = useMeasurementTemplate(dress ? 'womens' : 'thobe');
  // The window: two columns from 900px, a tab each under it.
  const windowWide = useMediaQuery('(min-width: 900px)');
  const windowLow = useMediaQuery('(max-height: 700px)', false);
  const none = useRef<HTMLElement>(null);
  // Hidden (its tab is closed) the box keeps the size it had, so it comes back as it was.
  const size = useElementSize(box ?? none, boxSize, true);
  const boxed = !!box;
  const wide = boxed ? size.w >= BOX.wideMin : windowWide;
  const low = boxed ? size.h > 0 && size.h < BOX.lowMax : windowLow;
  // «رسومي» around the thobe: a box of 700px; by the window, wherever the two columns are.
  const aroundRoom = boxed ? size.w >= BOX.aroundMin : windowWide;
  // The view the measurements are shown in: the shop's default until another is picked here (it lasts until the page closes).
  const offered = settings.enabledViews.filter((v) => TEMPLATE_VIEWS.includes(v));
  const [chosen, setChosen] = useState<TemplateView | null>(null);
  const view: TemplateView = chosen && offered.includes(chosen) ? chosen : offered.includes(settings.defaultView) ? settings.defaultView : offered[0] ?? 'data_drawing';
  // A short phone has no line to spare for the views (a line less is a measurement's row less, and
  // ten measurements would then be shown in two goes): the switch shares the top line with the page's name.
  const switchOnTop = wide || low;
  const viewSwitch = showMeasurements && offered.length > 1 && (
    <MeasureViewTabs views={offered} view={view} defaultView={settings.defaultView} onView={setChosen} narrow={boxed ? size.w < BOX.markMin : !wide} tight={!wide && switchOnTop} className={switchOnTop ? 'shrink-0' : 'flex-1'} />
  );
  return { template, settings, wide, low, aroundRoom, view, switchOnTop, viewSwitch };
}

/** Under 900px: the page's parts as tabs, and what sits at the line's end (the voice icon). */
export function MeasureTabs({ tabs, tab, onTab, label, end }: {
  tabs: ReadonlyArray<{ key: MeasureTab; name: string }>;
  tab: MeasureTab;
  onTab: (tab: MeasureTab) => void;
  label: string;
  end?: React.ReactNode;
}) {
  return (
    <div className="flex shrink-0 items-center gap-2">
      <div role="group" aria-label={label} data-measure-tabs=""
        className={cn(ORDER_FIT_CARD, 'grid min-w-0 flex-1 overflow-hidden')} style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
        {tabs.map(({ key, name }) => (
          <button key={key} type="button" data-tab={key} aria-pressed={tab === key} onClick={() => onTab(key)}
            className={cn('h-12 truncate rounded-none! px-2 text-sm font-extrabold', tab === key ? 'bg-brand/10 text-brand' : 'text-content-muted hover:text-content')}>
            {name}
          </button>
        ))}
      </div>
      {end}
    </div>
  );
}

export interface WorkspaceMeasures {
  dress: boolean;
  template: readonly TemplateField[];
  view: TemplateView;
  values: Measurements;
  onChange: (values: Measurements) => void;
  measurementUnit: MeasurementUnit;
  invalid?: ReadonlySet<string>;
}

export function MeasureWorkspace({ wide, boxed, boxRef, tab, measures, zones, around, onAll, panel, panelNote, extras, prefsTitle, prefsActions, sideFold }: {
  wide: boolean;
  /** It decides by its box (useMeasureViews' box): the preferences' column is a share of the box, not of the window. */
  boxed?: boolean;
  /** Its own element, for useMeasureViews' box. */
  boxRef?: RefObject<HTMLDivElement | null>;
  tab: MeasureTab;
  /** The measurements' box; left out: none (the activity has none, or they may not be seen). */
  measures?: WorkspaceMeasures;
  /** The thobe's parts to choose the preferences on; left out: no preferences on the thobe. */
  zones?: FigureStyleZones;
  /** «رسومي» on a computer: the preferences around the measurements' thobe, no box beside them. */
  around?: { extras?: React.ReactNode; extrasFilled?: boolean };
  /** What «عرض كل الخيارات» opens. */
  onAll: () => void;
  /** There is a preferences' box (the thobe's, or only what is under it). */
  panel: boolean;
  /** In place of the preferences, when the line has none (a service on the new order). */
  panelNote?: string;
  /** Under the thobe, in the preferences' box (a piece's «إضافات» and «التطريز»): its own tab under 900px. */
  extras?: React.ReactNode;
  /** The preferences' box's heading and what is beside «عرض كل الخيارات» (the customer's page). */
  prefsTitle?: string;
  prefsActions?: React.ReactNode;
  /** On a computer the preferences' box folds to a strip (the customer's page). */
  sideFold?: { folded: boolean; onFold: (folded: boolean) => void; strip: React.ReactNode; panelId: string };
}) {
  const { t, i18n } = useTranslation();
  const open = (name: MeasureTab) => wide || tab === name;
  const folded = wide && !!sideFold?.folded;
  const showPanel = panel && !around;
  // The box folds towards the screen's side it is on: the left in Arabic and Urdu.
  const Fold = isRtlLang(i18n.language) ? ChevronLeft : ChevronRight;
  return (
    <div ref={boxRef} className={cn('grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)]', FIT_GAP, wide && measures && showPanel && (folded ? 'grid-cols-[minmax(0,1fr)_56px]'
      : boxed ? 'grid-cols-[minmax(0,1fr)_clamp(320px,44%,480px)]' : 'grid-cols-[minmax(0,1fr)_clamp(380px,32vw,480px)]'))}>
      {measures && (
        <section aria-label={t('measurements.title')} data-measure-fields="" data-layout-column="" hidden={!open('measures')}
          className={cn(ORDER_FIT_CARD, 'min-h-0 min-w-0 overflow-hidden p-2 min-[900px]:p-3')}>
          <CompactMeasurements dress={measures.dress} template={measures.template} view={measures.view} values={measures.values} onChange={measures.onChange}
            measurementUnit={measures.measurementUnit} invalid={measures.invalid}
            // The parts' own buttons are the side column's; with no side column they are the thobe's here.
            styleZones={zones ? (around ? zones : { ...zones, markRef: undefined }) : undefined}
            around={around ? { onAll, extras: around.extras, extrasFilled: around.extrasFilled } : undefined} />
        </section>
      )}

      {showPanel && folded && sideFold!.strip}
      {showPanel && !folded && (
        <div data-measure-panel="" data-layout-column="" id={sideFold?.panelId} hidden={!wide && (tab === 'measures' || tab === 'data')}
          className={cn(ORDER_FIT_CARD, 'flex min-h-0 min-w-0 flex-col gap-2 overflow-hidden p-2.5 min-[900px]:p-3', sideFold && wide && 'relative ps-7 min-[900px]:ps-8')}>
          {sideFold && wide && (
            <button type="button" onClick={() => sideFold.onFold(true)} data-side-fold=""
              aria-expanded="true" aria-controls={sideFold.panelId} aria-label={t('customers.style_prefs.fold_side')} title={t('customers.style_prefs.fold_side')}
              className="absolute inset-y-0 start-0 my-auto grid h-14 w-6 place-items-center rounded-e-[10px]! rounded-s-none! border border-s-0 border-border bg-surface text-content-muted hover:text-brand">
              <Fold size={14} aria-hidden="true" />
            </button>
          )}
          {panelNote && <p role="status" data-measure-panel-note="" className="m-auto p-4 text-center text-base font-bold text-content-muted">{panelNote}</p>}
          {zones && (
            <div data-measure-prefs="" hidden={!open('figure')} className="flex min-h-0 flex-1 flex-col gap-1.5">
              <PrefsStage zones={zones} onAll={onAll} title={prefsTitle} actions={prefsActions} />
            </div>
          )}
          {extras && <div data-order-line-styles="" hidden={!open('extras') && !(boxed && tab === 'figure')}
            className={cn('grid shrink-0 gap-2', boxed ? 'grid-cols-2' : 'min-[900px]:grid-cols-2')}>{extras}</div>}
        </div>
      )}
    </div>
  );
}

export default MeasureWorkspace;
