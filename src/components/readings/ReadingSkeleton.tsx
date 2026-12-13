import { useTranslation } from 'react-i18next';
import { cn } from '../../lib/utils';

/**
 * Loading (seen-readings-design-task.md, phase 1): grey blocks the size of
 * the card that is coming -- a number card's 118px, or a list card's rows --
 * so nothing jumps when it arrives. Said once for a screen reader.
 */
export function ReadingSkeleton({ kind = 'card', rows = 3, className }: { kind?: 'kpi' | 'card'; rows?: number; className?: string }) {
  const { t } = useTranslation();
  const bar = 'rounded-md bg-surface-muted motion-safe:animate-pulse';
  return (
    <div aria-busy="true" className={cn('flex h-full min-w-0 flex-col gap-3 rounded-2xl border border-border bg-surface p-4', kind === 'kpi' ? 'min-h-[118px]' : 'main-640:p-5', className)}>
      <span className="sr-only">{t('home.loading')}</span>
      <span aria-hidden="true" className="flex items-center gap-2"><span className={cn(bar, 'size-[30px]')} /><span className={cn(bar, 'h-4 w-32')} /></span>
      {kind === 'kpi'
        ? <span aria-hidden="true" className={cn(bar, 'h-7 w-24')} />
        : Array.from({ length: rows }, (_, i) => <span key={i} aria-hidden="true" className={cn(bar, 'h-5 w-full')} />)}
    </div>
  );
}
