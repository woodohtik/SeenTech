import React from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshCw } from 'lucide-react';
import { cn } from '../../../lib/utils';

/**
 * A line from the system, not from Salem (item 6): a light yellow strip in the middle, like
 * the chat apps' notes -- the note at the start of every conversation, today's limit, the
 * assistant switched off, a reply that did not arrive (with «جرّب مرة ثانية» when it can).
 */
export function SystemChip({ children, onRetry, live = false, className }: {
  children: React.ReactNode;
  onRetry?: () => void;
  /** Read out when it appears (a refusal or an error), not for the standing note. */
  live?: boolean;
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <div
      data-system-chip=""
      role={live ? 'status' : undefined}
      className={cn(
        'self-center max-w-[88%] mt-[10px] rounded-[7.5px] bg-[var(--sc-sys)] px-[12px] py-[6px] text-center',
        'text-sm leading-[18px] text-[var(--sc-sys-ink)] shadow-[var(--sc-shadow)] flex flex-col items-center gap-1',
        className,
      )}
    >
      <span>{children}</span>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="min-h-11 px-3 inline-flex items-center gap-1.5 !rounded-[7.5px] text-[14px] font-semibold text-[var(--sc-link)] hover:bg-black/5"
        >
          <RefreshCw size={16} aria-hidden="true" />
          <span>{t('ai.retry')}</span>
        </button>
      )}
    </div>
  );
}
