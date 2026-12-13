import React from 'react';
import { cn } from '../../lib/utils';

/**
 * A page's readings (seen-readings-design-task.md, Q2): the numbers first,
 * four a row from 1024px of content and two under; then the list cards, two
 * a row from 900 and one under. Rows stretch, so the cards in a row are as
 * tall as each other. A wide card (a table of many columns) takes a whole
 * row with `main-900:col-span-2`.
 */
export function ReadingGrid({ kind, id, className, children }: { kind: 'kpis' | 'cards'; id?: string; className?: string; children: React.ReactNode }) {
  return (
    <div id={id} data-reading-grid={kind} className={cn(
      'grid min-w-0 items-stretch gap-3 main-640:gap-4',
      kind === 'kpis' ? 'grid-cols-2 main-1024:grid-cols-4' : 'grid-cols-1 main-900:grid-cols-2',
      className,
    )}>
      {children}
    </div>
  );
}
