import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import ThobeMeasurementSelector from '../ThobeMeasurementSelector';
import { WomensMeasurementSelector } from './WomensMeasurementSelector';
import MeasurementDataForm from './MeasurementDataForm';
import MeasurementFigureForm from './MeasurementFigureForm';
import type { MeasurementSetKey } from '../../constants/measurementFields';
import { TEMPLATE_VIEWS, type TemplateField, type TemplateView } from '../../constants/measurementTemplate';
import { useMeasurementTemplate } from '../../hooks/useMeasurementTemplate';
import { cn } from '../../lib/utils';

type ThobeProps = React.ComponentProps<typeof ThobeMeasurementSelector>;

/** This device's last view (seen-measurement-templates-task.md, question 2). */
export const MEASUREMENT_VIEW_KEY = 'seen.measurements.view';
const readView = (): TemplateView | null => {
  try {
    const v = localStorage.getItem(MEASUREMENT_VIEW_KEY) as TemplateView | null;
    return v && TEMPLATE_VIEWS.includes(v) ? v : null;
  } catch { return null; }
};
const writeView = (v: TemplateView) => { try { localStorage.setItem(MEASUREMENT_VIEW_KEY, v); } catch { /* this visit only */ } };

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
 * its settings; this device remembers its own choice. One view only (the
 * customer's link, or a shop that shows one): no tabs. Read only: today's
 * screen.
 */
export function MeasurementSelector({ set, template: given, views, ...props }: ThobeProps & {
  set: MeasurementSetKey | string | null | undefined;
  /** The template, when not the signed-in shop's (the customer's link). */
  template?: TemplateField[];
  /** The views offered, when not the shop's settings (the customer's link: data only). */
  views?: TemplateView[];
}) {
  const { t } = useTranslation();
  const setKey: MeasurementSetKey = set === 'womens' ? 'womens' : 'thobe';
  const { template, settings } = useMeasurementTemplate(setKey, given);
  const offered = (views ?? settings.enabledViews).filter((v) => TEMPLATE_VIEWS.includes(v));
  const fallback = offered.includes(settings.defaultView) ? settings.defaultView : offered[0] ?? 'data_drawing';
  const [chosen, setChosen] = useState<TemplateView | null>(() => readView());
  const view: TemplateView = props.readOnly ? 'data_drawing' : chosen && offered.includes(chosen) ? chosen : fallback;
  const showTabs = !props.readOnly && offered.length > 1;
  const choose = (v: TemplateView) => { setChosen(v); writeView(v); };

  const { fabricEstimate, ...common } = props;
  let body: React.ReactNode;
  if (view === 'data') {
    body = <MeasurementDataForm {...common} template={template} />;
  } else if (view === 'figure') {
    body = <MeasurementFigureForm {...common} template={template} setKey={setKey} />;
  } else if (setKey === 'womens') {
    body = <WomensMeasurementSelector {...common} template={template} />;
  } else {
    body = <ThobeMeasurementSelector {...common} fabricEstimate={fabricEstimate} template={template} />;
  }

  return (
    <div className="space-y-3">
      {showTabs && (
        <div role="tablist" aria-label={t('measurements.views_label')} className="inline-flex w-full rounded-[8px] border border-border bg-surface-muted p-1 sm:w-auto">
          {offered.map((v) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={view === v}
              onClick={() => choose(v)}
              className={cn('h-11 flex-1 rounded-[6px] px-4 text-base font-semibold transition-colors sm:flex-none',
                view === v ? 'bg-surface text-content shadow-sm' : 'text-content-muted hover:text-content')}
            >
              {t(VIEW_LABEL[v])}
            </button>
          ))}
        </div>
      )}
      {body}
    </div>
  );
}

export default MeasurementSelector;
