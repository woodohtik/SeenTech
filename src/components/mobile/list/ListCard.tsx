import React from 'react';
import { cn } from '../../../lib/utils';

export type Tone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger' | 'violet';

const PILL: Record<Tone, string> = {
  neutral: 'bg-surface-muted text-content-muted',
  brand: 'bg-brand/10 text-brand',
  success: 'bg-success/10 text-success',
  warning: 'bg-warning/15 text-warning',
  danger: 'bg-danger/10 text-danger',
  violet: 'bg-violet-500/10 text-violet-700 dark:text-violet-300',
};

export interface ListCardProps {
  title: React.ReactNode;
  /** Beside the title, muted: the order's number, a code. */
  number?: React.ReactNode;
  /** The line under it: a few short facts. */
  meta?: React.ReactNode[];
  status?: { label: string; tone: Tone };
  /** The footer's number that matters (what is left to pay), at its start. */
  figure?: React.ReactNode;
  /** The card's one action; the rest are in its sheet (onOpen). */
  primary?: { label: string; onClick: () => void; quiet?: boolean };
  /** A press on the card: the sheet with all its actions. */
  onOpen: () => void;
  /** The card's name for a screen reader, when the title is not text. */
  openLabel?: string;
  leading?: React.ReactNode;
}

/**
 * seen-mobile-first-task.md, rule 4 (docs/responsive/specs/mobile-list.md): a card is a fact and one action.
 * Its title line (the name and the number), a line of facts, its status; under them the number that matters
 * and ONE button. A press anywhere else opens the sheet with every action, the dangerous ones last.
 */
export function ListCard({ title, number, meta, status, figure, primary, onOpen, openLabel, leading }: ListCardProps) {
  return (
    <article data-list-card className="relative rounded-2xl border border-border bg-surface px-3.5 py-2.5 transition-transform active:scale-[.985] motion-reduce:transition-none">
      <div className="flex items-start gap-2.5">
        {leading}
        <div className="min-w-0 flex-1">
          <h3 className="m-0 truncate text-[0.96875rem] font-black leading-snug text-content">
            {/* The whole card is this button's to press (after:inset-0, so no 48px of its own: data-touch-ok); the one action sits above it. */}
            <button type="button" data-touch-ok onClick={onOpen} aria-label={openLabel} className="min-h-6 text-start after:absolute after:inset-0 after:rounded-2xl after:content-['']">
              {title}
            </button>
            {number && <span className="mx-1.5 font-bold text-content-muted tabular-nums [unicode-bidi:isolate]" dir="ltr">{number}</span>}
          </h3>
          {meta && meta.length > 0 && (
            <p className="m-0 mt-0.5 flex flex-wrap gap-x-2.5 text-[0.8125rem] text-content-muted">
              {meta.map((m, i) => <span key={i}>{m}</span>)}
            </p>
          )}
        </div>
        {status && <span className={cn('shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[0.78125rem] font-extrabold', PILL[status.tone])}>{status.label}</span>}
      </div>
      {(figure || primary) && (
        <div className="mt-1.5 flex items-center gap-2 border-t border-dashed border-border pt-1.5">
          {figure && <div className="min-w-0 text-[0.875rem] text-content-muted">{figure}</div>}
          {primary && (
            <button
              type="button"
              onClick={primary.onClick}
              className={cn('relative z-10 ms-auto h-11 shrink-0 rounded-xl px-4 text-[0.875rem] font-black', primary.quiet ? 'bg-brand/10 text-brand' : 'bg-brand text-white')}
            >
              {primary.label}
            </button>
          )}
        </div>
      )}
    </article>
  );
}

/** The cards one under the other on the phone; two by two once the content is 640px wide (a tablet upright). */
export function ListCards({ children, label }: { children: React.ReactNode; label: string }) {
  return <div role="list" aria-label={label} className="grid gap-1.5 main-640:grid-cols-2 lg:hidden [&>*]:[content-visibility:auto]">{React.Children.map(children, (c) => c && <div role="listitem">{c}</div>)}</div>;
}
