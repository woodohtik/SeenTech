import React from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { cn } from '../../lib/utils';
import { ReadingIcon, type ReadingTone } from './ReadingCard';
import { ReadingNumber } from './ReadingNumber';

export interface ReadingKpiProps {
  title: React.ReactNode;
  icon?: React.ReactNode;
  tone?: ReadingTone;
  /** The number: a string, <PriceDisplay/>, a «—». */
  value: React.ReactNode;
  /** A change in percent: an arrow and the share, green up, red down. */
  delta?: number | null;
  /** The change's test id (the owner's card keeps its old one). */
  deltaTestId?: string;
  /** The line at the bottom: the comparison, the breakdown. */
  detail?: React.ReactNode;
  /** With onClick the card is a button (it opens the list behind the number). */
  onClick?: () => void;
  /** The reading's name (homeMatrix.json), on the card as data-card. */
  card?: string;
  id?: string;
  testId?: string;
}

/**
 * A number card (seen-readings-design-task.md, phase 1): the title with a
 * small icon, the number (24px; 20px under 640, two to a phone row), the
 * change and the detail on the last line, held to the bottom. Every card in
 * a row has the same floor (118px) and stretches with it.
 */
export function ReadingKpi({ title, icon, tone = 'brand', value, delta, deltaTestId = 'reading-delta', detail, onClick, card, id, testId }: ReadingKpiProps) {
  const { t } = useTranslation();
  const up = delta !== undefined && delta !== null && delta >= 0;
  const body = (
    <>
      <span className="flex min-w-0 items-center gap-2 text-sm font-bold text-content-muted">
        {icon && <ReadingIcon tone={tone}>{icon}</ReadingIcon>}
        <span className="min-w-0 line-clamp-2">{title}</span>
      </span>
      <span className="block min-w-0 whitespace-nowrap text-xl font-black leading-tight text-content tabular-nums main-640:text-2xl">{value}</span>
      {(delta !== undefined && delta !== null) || detail ? (
        <span className="mt-auto flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-bold text-content-muted">
          {delta !== undefined && delta !== null && (
            <span data-testid={deltaTestId} className={cn('inline-flex items-center gap-0.5', up ? 'text-success' : 'text-danger')}>
              {up ? <ArrowUpRight size={16} aria-hidden="true" /> : <ArrowDownRight size={16} aria-hidden="true" />}
              <span className="sr-only">{up ? t('readings.up') : t('readings.down')}</span>
              <ReadingNumber>{`${up ? '+' : ''}${delta}%`}</ReadingNumber>
            </span>
          )}
          {detail && <span className="min-w-0">{detail}</span>}
        </span>
      ) : null}
    </>
  );
  const shell = cn(
    'flex h-full min-h-[118px] w-full min-w-0 flex-col gap-1.5 rounded-2xl border border-border bg-surface p-4 text-start',
    onClick && 'cursor-pointer transition-colors hover:border-brand/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand',
  );
  return onClick
    ? <button type="button" id={id} data-card={card} data-testid={testId} data-reading="kpi" onClick={onClick} className={shell}>{body}</button>
    : <div id={id} data-card={card} data-testid={testId} data-reading="kpi" className={shell}>{body}</div>;
}
