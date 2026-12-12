import React from 'react';
import { cn } from '../../lib/utils';

/**
 * The readings' parts (seen-readings-design-task.md, phase 1): one card for
 * every reading on «الرئيسية» (each job) and «التقارير», after its mockup.
 * Q3: the tone colours the icon and the badges only; the numbers are the
 * text's colour.
 */
export type ReadingTone = 'brand' | 'success' | 'warning' | 'danger';

export const TONE_ICON: Record<ReadingTone, string> = {
  brand: 'bg-brand/10 text-brand',
  success: 'bg-[var(--seen-success-bg)] text-success',
  warning: 'bg-[var(--seen-warning-bg)] text-warning',
  danger: 'bg-[var(--seen-danger-bg)] text-danger',
};

/** The icon on its 30px tile, in the card's tone. */
export function ReadingIcon({ tone = 'brand', children }: { tone?: ReadingTone; children: React.ReactNode }) {
  return (
    <span aria-hidden="true" className={cn('flex size-[30px] shrink-0 items-center justify-center rounded-lg [&>svg]:size-4', TONE_ICON[tone])}>
      {children}
    </span>
  );
}

export interface ReadingCardProps {
  /** Short: what it is. What used to be in brackets goes in `hint` (Q4). */
  title: React.ReactNode;
  /** One line under the title: the period, the rule. */
  hint?: React.ReactNode;
  icon?: React.ReactNode;
  tone?: ReadingTone;
  /** The card's own total, at the header's end. */
  total?: React.ReactNode;
  /** A control at the header's end (a button, a link). */
  action?: React.ReactNode;
  /** «عرض الكل» and the like, held to the card's bottom. */
  footer?: React.ReactNode;
  /** The reading's name (homeMatrix.json), on the card as data-card. */
  card?: string;
  testId?: string;
  id?: string;
  className?: string;
  children?: React.ReactNode;
}

/**
 * A reading's frame: 16px corners, the border, no shadow, 16px padding
 * (20px from 640), as tall as its row (h-full in a stretched grid). The
 * header: the icon, the title (15px), the total at the end; the hint a
 * muted line under it -- 14px, the app's floor (responsiveGuard), where the
 * mockup has 12.
 */
export function ReadingCard({ title, hint, icon, tone = 'brand', total, action, footer, card, testId, id, className, children }: ReadingCardProps) {
  return (
    <section id={id} data-card={card} data-testid={testId} data-reading="card"
      className={cn('flex h-full min-w-0 flex-col rounded-2xl border border-border bg-surface p-4 main-640:p-5', className)}>
      <header className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        {icon && <ReadingIcon tone={tone}>{icon}</ReadingIcon>}
        <h3 className="m-0 min-w-0 text-[15px] font-black leading-6 text-content">{title}</h3>
        {(total !== undefined || action) && (
          <span className="ms-auto flex min-w-0 flex-wrap items-center justify-end gap-2">
            {total !== undefined && <span className="whitespace-nowrap text-[15px] font-black text-content tabular-nums">{total}</span>}
            {action}
          </span>
        )}
      </header>
      {hint && <p className={cn('m-0 mt-0.5 text-sm font-medium text-content-muted', icon && 'ps-[38px]')}>{hint}</p>}
      {children !== undefined && children !== null && children !== false && <div className="mt-3 min-w-0">{children}</div>}
      {footer && <div className="mt-auto pt-3 text-sm font-bold">{footer}</div>}
    </section>
  );
}
