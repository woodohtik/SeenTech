import React from 'react';
import { AlertTriangle, Check, Clock } from 'lucide-react';
import { cn } from '../../lib/utils';

const TONE = {
  good: { icon: Check, color: 'bg-[var(--seen-success-bg)] text-success' },
  wait: { icon: Clock, color: 'bg-[var(--seen-warning-bg)] text-warning' },
  bad: { icon: AlertTriangle, color: 'bg-[var(--seen-danger-bg)] text-danger' },
} as const;
export type PillTone = keyof typeof TONE;

/** A state in one word, with its icon: never by colour alone. */
export function StatusPill({ tone, children }: { tone: PillTone; children: React.ReactNode }) {
  const { icon: Icon, color } = TONE[tone];
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 text-base font-medium', color)}>
      <Icon size={16} className="shrink-0" aria-hidden="true" />
      {children}
    </span>
  );
}
