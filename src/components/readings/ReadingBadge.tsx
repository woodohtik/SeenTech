import React from 'react';
import { cn } from '../../lib/utils';

export type BadgeTone = 'danger' | 'warning' | 'success' | 'neutral';

// DESIGN.md's status pairs, each 4.5:1 or more at 14px (as StatBadge's).
const TONES: Record<BadgeTone, string> = {
  danger: 'bg-[var(--seen-danger-bg)] text-danger',
  warning: 'bg-[var(--seen-warning-bg)] text-warning',
  success: 'bg-[var(--seen-success-bg)] text-success',
  neutral: 'bg-surface-muted text-content',
};

/**
 * A status on a reading (seen-readings-design-task.md, Q3): red for what
 * needs acting on (over the limit, late, over 60 days), amber to notice,
 * green when sound, grey for a plain count. In place of a red row.
 */
export function ReadingBadge({ tone = 'neutral', children, className }: { tone?: BadgeTone; children: React.ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex max-w-full items-center whitespace-nowrap rounded-full px-2 py-0.5 text-sm font-bold leading-5 tabular-nums', TONES[tone], className)}>
      {children}
    </span>
  );
}
