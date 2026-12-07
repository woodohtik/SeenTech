import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import ThobeMeasurementSelector from '../ThobeMeasurementSelector';
import { WomensMeasurementSelector } from './WomensMeasurementSelector';
import MeasurementDataForm from './MeasurementDataForm';
import MeasurementFigureForm from './MeasurementFigureForm';
import type { MeasurementSetKey } from '../../constants/measurementFields';
import { TEMPLATE_VIEWS, type TemplateField, type TemplateView } from '../../constants/measurementTemplate';
import { useMeasurementTemplate } from '../../hooks/useMeasurementTemplate';
import { cn } from '../../lib/utils';
import { useVerticalConfig } from '../../hooks/useVerticalConfig';
import { MakeDefaultView } from './MakeDefaultView';
import { RetiredMeasurements } from './RetiredMeasurements';
import { AdvancedHiddenNotice } from './AdvancedHiddenNotice';

type ThobeProps = React.ComponentProps<typeof ThobeMeasurementSelector>;

/**
 * A device no longer keeps its own view
 * (seen-measurements-default-view-fields-style-on-order-task.md, question 1):
 * it overrode the shop's default for good. The old key is cleared once.
 */
const OLD_VIEW_KEY = 'seen.measurements.view';
try { localStorage.removeItem(OLD_VIEW_KEY); } catch { /* nothing kept */ }

const VIEW_LABEL: Record<TemplateView, string> = {
  data: 'measurements.view_data',
  figure: 'measurements.view_figure',
  data_drawing: 'measurements.view_data_drawing',
};

/**
 * The shop's measurement selector (seen-open-verticals-task.md, wave 1):
 * verticals.capabilities.body_measurements picks the set -- the thobe's or
 * the women's. Same props for both; the thobe's fabric estimate applies to
 * the thobe only.
 *
 * seen-measurement-templates-task.md: the shop's template (its order and
 * its own measurements) and three views of the same values -- «بيانات»,
 * «رسومي» and «بيانات ورسم» (today's screen, the default). Switching loses
 * nothing: one values object. The shop's default and shown views come from
 * its settings; a switch lasts until the window closes. One view only (the
 * customer's link, or a shop that shows one): no tabs. Read only: today's
 * screen.
 */
export function MeasurementSelector({ set, template: given, views, onView, retired = true, compactTabs = false, figureRoom, ...props }: ThobeProps & {
  set: MeasurementSetKey | string | null | undefined;
  /** The template, when not the signed-in shop's (the customer's link). */
  template?: TemplateField[];
  /** The views offered, when not the shop's settings (the customer's link: data only). */
  views?: TemplateView[];
  /** Told which view is shown, at first and on every switch (a piece's page: a view without a drawing gets the piece's own thobe). */
  onView?: (view: TemplateView) => void;
  /** false: no list of the measurements the shop turned off under the view (a piece's page shows it in a window of its own). */
  retired?: boolean;
  /** The views' switch in one line on a narrow screen: each button as wide as its name (a piece's page on a phone). */
  compactTabs?: boolean;
  /** The height the «رسومي» view's thobe may take, in px: it is drawn no taller, down to the 640px that keeps its boxes apart (a piece's page). */
  figureRoom?: number;
}) {
  const { t } = useTranslation();
  const setKey: MeasurementSetKey = set === 'womens' ? 'womens' : 'thobe';
  const { template, settings } = useMeasurementTemplate(setKey, given);
  const offered = (views ?? settings.enabledViews).filter((v) => TEMPLATE_VIEWS.includes(v));
  const fallback = offered.includes(settings.defaultView) ? settings.defaultView : offered[0] ?? 'data_drawing';
  const [chosen, setChosen] = useState<TemplateView | null>(null);
  const view: TemplateView = props.readOnly ? 'data_drawing' : chosen && offered.includes(chosen) ? chosen : fallback;
  const showTabs = !props.readOnly && offered.length > 1;
  const { tenantId } = useVerticalConfig();
  // The shop's own screens only: not the customer's link nor the settings' preview (they pass `views`).
  const canMakeDefault = showTabs && !views && !given && !!tenantId;
  const tell = useRef(onView);
  useEffect(() => { tell.current = onView; });
  useEffect(() => { tell.current?.(view); }, [view]);

  const { fabricEstimate, styleZones, stickyFigure, ...common } = props;
  let body: React.ReactNode;
  if (view === 'data') {
    body = <MeasurementDataForm {...common} template={template} />;
  } else if (view === 'figure') {
    body = <MeasurementFigureForm {...common} template={template} setKey={setKey} styleZones={styleZones} maxBoardHeight={figureRoom} />;
  } else if (setKey === 'womens') {
    body = <WomensMeasurementSelector {...common} template={template} stickyFigure={stickyFigure} />;
  } else {
    body = <ThobeMeasurementSelector {...common} fabricEstimate={fabricEstimate} template={template} styleZones={styleZones} stickyFigure={stickyFigure} />;
  }

  return (
    <div className="space-y-3">
      {!props.readOnly && !views && !given && !!tenantId && <AdvancedHiddenNotice tenantId={tenantId} />}
      {showTabs && (
        <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label={t('measurements.views_label')} className="inline-flex w-full rounded-[8px] border border-border bg-surface-muted p-1 sm:w-auto">
          {offered.map((v) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={view === v}
              onClick={() => setChosen(v)}
              className={cn('h-11 rounded-[6px] font-semibold transition-colors sm:flex-none',
                compactTabs ? 'flex-auto whitespace-nowrap px-2 text-sm' : 'flex-1 px-4 text-base',
                view === v ? 'bg-surface text-content shadow-sm' : 'text-content-muted hover:text-content')}
            >
              {t(VIEW_LABEL[v])}
              {v === settings.defaultView && !views && <span className={cn('text-sm font-medium text-content-muted', compactTabs ? 'ms-1' : 'ms-1.5')}>({t('measurements.default_view_mark')})</span>}
            </button>
          ))}
        </div>
        {canMakeDefault && <MakeDefaultView view={view} label={t(VIEW_LABEL[view])} tenantId={tenantId!} setKey={setKey} settings={settings} />}
        </div>
      )}
      {body}
      {retired && <RetiredMeasurements template={template} values={props.values} measurementUnit={props.measurementUnit} />}
    </div>
  );
}

export default MeasurementSelector;
