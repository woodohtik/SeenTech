import React, { useId } from 'react';
import { cn } from '../../../lib/utils';

export interface GuardedButtonProps {
  allowed: boolean;
  /** Who may use it, shown when the role may not. */
  reason: string;
  onClick: () => void;
  icon?: React.ReactNode;
  tone?: 'default' | 'primary' | 'danger';
  busy?: boolean;
  children: React.ReactNode;
}

/**
 * seen-admin-tenant-page-task.md: a button this role may not use stays in place, disabled, with the
 * reason on it (title for the mouse, aria-describedby for a screen reader).
 */
export default function GuardedButton({ allowed, reason, onClick, icon, tone = 'default', busy, children }: GuardedButtonProps) {
  const id = useId();
  return (
    <>
      <button
        type="button"
        onClick={onClick}
        disabled={!allowed || busy}
        title={allowed ? undefined : reason}
        aria-describedby={allowed ? undefined : `${id}-why`}
        className={cn(
          'h-10 px-4 rounded-xl text-sm font-black flex items-center gap-2 whitespace-nowrap transition-colors border',
          'disabled:opacity-50 disabled:cursor-not-allowed',
          tone === 'primary' && 'bg-brand text-white border-brand hover:bg-brand/90',
          tone === 'danger' && 'bg-[var(--seen-danger-bg)] text-danger border-danger/30 hover:bg-danger/15',
          tone === 'default' && 'bg-surface text-content border-border hover:bg-surface-muted',
        )}
      >
        {icon}
        {children}
      </button>
      {!allowed && <span id={`${id}-why`} className="sr-only">{reason}</span>}
    </>
  );
}
