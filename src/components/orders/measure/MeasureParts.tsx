import React from 'react';
import { useTranslation } from 'react-i18next';
import { LayoutGrid } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { partLabelKey, type FigureStyleZones } from '../../measurements/ThobeStyleZones';

/**
 * seen-quick-start-and-no-scroll-order-task.md, phase 4: «تفضيلات هذي القطعة»
 * in the panel -- a button for each part of the thobe the shop offers, with
 * how many of its options are chosen, opening the same window as pressing the
 * part on the drawing (named in short here: five of them share the panel's
 * width; the full name is the button's own name and its title); and «عرض كل الخيارات», which opens the whole list in a
 * window instead of stretching the page. `compact` (a short window): no line
 * for the name -- «الكل» is the row's last button.
 */
export function MeasureParts({ zones, onAll, compact = false, cols }: { zones: FigureStyleZones; onAll: () => void; compact?: boolean; /** Buttons in a row (a narrow column: two rows of three, each name whole). Left out: one row. */ cols?: number }) {
  const { t } = useTranslation();
  const total = zones.parts.reduce((sum, part) => sum + (zones.counts[part] ?? 0), 0);
  return (
    <section aria-label={t('orders.line_page.prefs')} data-measure-parts="" className="shrink-0 space-y-1.5">
      {!compact && (
      <div className="flex items-center justify-between gap-2">
        <h3 className="m-0 min-w-0 truncate text-sm font-extrabold text-content">
          {t('orders.line_page.prefs')}
          {total > 0 && <span className="ms-1 font-medium text-content-muted" data-measure-parts-count="">({total})</span>}
        </h3>
        <button type="button" onClick={onAll} aria-haspopup="dialog"
          className="inline-flex min-h-9 shrink-0 items-center gap-1.5 px-2 text-sm font-bold text-brand hover:bg-brand/10">
          <LayoutGrid size={16} aria-hidden="true" />
          {t('measurements.style_tap.show_all')}
        </button>
      </div>
      )}
      <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${cols ?? zones.parts.length + (compact ? 1 : 0)}, minmax(0, 1fr))` }}>
        {zones.parts.map((part) => {
          const n = zones.counts[part] ?? 0;
          const full = t(partLabelKey(part));
          return (
            <button key={part} type="button" data-part={part} onClick={() => zones.onPick(part)} aria-haspopup="dialog" aria-controls={zones.panelId}
              title={full} aria-label={n > 0 ? `${full}، ${t('measurements.style_tap.mark_count', { count: n })}` : full}
              className={cn('flex min-h-12 min-w-0 flex-col items-center justify-center border bg-surface px-0.5 text-sm leading-tight hover:border-brand',
                n > 0 ? 'border-brand/50' : 'border-border')}>
              <span className="max-w-full truncate font-bold text-content">{t(`orders.fit.part_short.${part}`, full)}</span>
              <span className={cn('max-w-full truncate', n > 0 ? 'font-bold text-brand' : 'text-content-muted')}>
                {n > 0 ? t('measurements.style_tap.mark_count', { count: n }) : '—'}
              </span>
            </button>
          );
        })}
        {compact && (
          <button type="button" onClick={onAll} aria-haspopup="dialog" aria-label={t('measurements.style_tap.show_all')} title={t('measurements.style_tap.show_all')}
            className="flex min-h-12 min-w-0 flex-col items-center justify-center border border-border bg-surface px-1 text-sm font-bold leading-tight text-brand hover:border-brand">
            <LayoutGrid size={16} aria-hidden="true" />
            <span className="max-w-full truncate">{t('measurements.style_tap.all')}{total > 0 && ` (${total})`}</span>
          </button>
        )}
      </div>
    </section>
  );
}

export default MeasureParts;
