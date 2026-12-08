import React from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '../../../lib/utils';
import type { TemplateView } from '../../../constants/measurementTemplate';

export const VIEW_LABEL_KEY: Record<TemplateView, string> = {
  data: 'measurements.view_data',
  figure: 'measurements.view_figure',
  data_drawing: 'measurements.view_data_drawing',
};

/**
 * The shop's views of the measurements as one switch for a page's top line
 * (seen-piece-measure-fit-screen-task.md, phase 1): the same three buttons as
 * the customer's page, the shop's default marked. `narrow`: each button as
 * wide as its share of the line, without the mark (a phone).
 */
export function MeasureViewTabs({ views, view, defaultView, onView, narrow = false, tight = false, className }: {
  views: readonly TemplateView[];
  view: TemplateView;
  defaultView: TemplateView;
  onView: (view: TemplateView) => void;
  narrow?: boolean;
  /** In the top line of a short phone, beside the piece's name: the least padding. */
  tight?: boolean;
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <div role="tablist" aria-label={t('measurements.views_label')} data-measure-views="" className={cn('flex min-w-0 rounded-[10px] border border-border bg-surface-muted', tight ? 'p-0.5' : 'p-1', className)}>
      {views.map((v) => (
        <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => onView(v)}
          className={cn('min-h-10 whitespace-nowrap text-sm font-bold transition-colors motion-reduce:transition-none', tight ? 'min-w-0 flex-auto px-1.5' : narrow ? 'min-w-0 flex-auto px-2' : 'px-3',
            view === v ? 'bg-surface text-content shadow-sm' : 'text-content-muted hover:text-content')}>
          {t(VIEW_LABEL_KEY[v])}
          {!narrow && v === defaultView && <span className="ms-1 font-medium text-content-muted">({t('measurements.default_view_mark')})</span>}
        </button>
      ))}
    </div>
  );
}
