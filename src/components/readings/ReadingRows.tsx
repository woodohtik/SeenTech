import React from 'react';
import { Link } from 'react-router-dom';
import { cn } from '../../lib/utils';

export interface ReadingRow {
  key: string;
  /** The name. */
  label: React.ReactNode;
  /** A small line under the name: the date, how many. */
  meta?: React.ReactNode;
  /** At the line's end: the number (even digits), badges, a button. */
  value?: React.ReactNode;
  /** The row opens something (a list): then it is a 44px button. */
  onClick?: () => void;
  /** The row opens a page: then it is a 44px link. */
  to?: string;
  /** A marker for tests and the layout guard (e.g. data-flagged). */
  data?: Record<string, string | undefined>;
}

/**
 * Rows of «a name and its detail ... the value» (seen-readings-design-task.md,
 * phase 1): a thin line between them, no boxes, no red row -- a status is a
 * badge (ReadingBadge) in `value`. The value sits at the end, in even digits.
 */
const ROW_BUTTON = '-mx-2 flex min-h-11 w-[calc(100%+1rem)] min-w-0 items-center gap-3 rounded-lg px-2 py-2 text-start hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand';

export function ReadingRows({ rows, testId }: { rows: ReadingRow[]; testId?: string }) {
  return (
    <ul className="m-0 list-none p-0" data-testid={testId}>
      {rows.map((r, i) => {
        const inner = (
          <>
            <span className="min-w-0">
              <span className="block font-bold text-content">{r.label}</span>
              {r.meta && <span className="block text-sm font-medium text-content-muted">{r.meta}</span>}
            </span>
            {r.value !== undefined && r.value !== null && (
              <span className="ms-auto flex min-w-0 flex-wrap items-center justify-end gap-1.5 font-black text-content tabular-nums">{r.value}</span>
            )}
          </>
        );
        return (
          <li key={r.key} {...r.data} className={cn('flex min-w-0 items-center gap-3 text-sm', i > 0 && 'border-t border-border', !r.onClick && !r.to && 'py-2.5')}>
            {r.to ? (
              <Link to={r.to} className={ROW_BUTTON}>{inner}</Link>
            ) : r.onClick ? (
              <button type="button" onClick={r.onClick} className={ROW_BUTTON}>
                {inner}
              </button>
            ) : inner}
          </li>
        );
      })}
    </ul>
  );
}
