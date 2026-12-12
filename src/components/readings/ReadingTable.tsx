import React from 'react';
import { cn } from '../../lib/utils';

export interface ReadingColumn {
  key: string;
  label: string;
  /** A number: at the end, in even digits. */
  numeric?: boolean;
}

export interface ReadingTableRow {
  key: string;
  cells: Record<string, React.ReactNode>;
  data?: Record<string, string | undefined>;
}

/**
 * A readings table (seen-readings-design-task.md, phase 1): a small grey
 * head, the numbers at the end in even digits, an optional total under a
 * 2px line. Under 640px of content each row is a block -- the first column
 * its name, then «column: value» lines -- not a table to scroll sideways.
 * One table in the page either way (CSS only: no second copy to read).
 * The head is 14px, the app's floor (responsiveGuard), where the mockup has 12.
 */
export function ReadingTable({ caption, columns, rows, total, totalData, testId }: {
  caption: string;
  columns: ReadingColumn[];
  rows: ReadingTableRow[];
  total?: Record<string, React.ReactNode>;
  /** Markers on the total row (e.g. a data-testid). */
  totalData?: Record<string, string | undefined>;
  testId?: string;
}) {
  const [first, ...rest] = columns;
  const cell = (c: ReadingColumn) => cn(
    'flex items-baseline justify-between gap-3 py-0.5 main-640:table-cell main-640:py-2.5 main-640:ps-3',
    'before:font-bold before:text-content-muted before:content-[attr(data-label)] main-640:before:content-none',
    c.numeric && 'tabular-nums main-640:text-end',
  );
  const line = (cells: Record<string, React.ReactNode>, key: string, extra?: { total?: boolean; data?: Record<string, string | undefined> }) => (
    <tr key={key} {...extra?.data} data-total={extra?.total ? '' : undefined}
      className={cn('block border-t py-2.5 main-640:table-row main-640:py-0', extra?.total ? 'border-t-2 border-content font-black text-brand' : 'border-border')}>
      <th scope="row" className="block text-start font-bold text-content main-640:table-cell main-640:py-2.5">{cells[first.key]}</th>
      {rest.map((c) => <td key={c.key} data-label={c.label} className={cell(c)}>{cells[c.key]}</td>)}
    </tr>
  );
  return (
    <table data-testid={testId} data-reading-table="" className="block w-full border-collapse text-sm main-640:table">
      <caption className="sr-only">{caption}</caption>
      <thead className="sr-only main-640:not-sr-only main-640:table-header-group">
        <tr>
          {columns.map((c, i) => (
            <th key={c.key} scope="col" className={cn('pb-1.5 text-sm font-bold text-content-muted', i === 0 ? 'text-start' : 'ps-3', c.numeric ? 'text-end' : i > 0 && 'text-start')}>{c.label}</th>
          ))}
        </tr>
      </thead>
      <tbody className="block font-bold text-content main-640:table-row-group">
        {rows.map((r) => line(r.cells, r.key, { data: r.data }))}
        {total && line(total, '__total', { total: true, data: totalData })}
      </tbody>
    </table>
  );
}
