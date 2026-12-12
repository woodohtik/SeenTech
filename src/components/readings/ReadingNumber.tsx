import React from 'react';
import { cn } from '../../lib/utils';

/**
 * A percentage or a count inside Arabic (seen-readings-design-task.md,
 * phase 1): read left to right on its own (isolated), in even digits,
 * never broken. Money goes through PriceDisplay as it is.
 */
export function ReadingNumber({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span dir="ltr" className={cn('whitespace-nowrap tabular-nums [unicode-bidi:isolate]', className)}>{children}</span>;
}
