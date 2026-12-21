import type React from 'react';
import { useTranslation } from 'react-i18next';
import { SlidersHorizontal } from 'lucide-react';
import { cn } from '../../../lib/utils';

export interface Chip<K extends string = string> { key: K; label: string; count?: number }

interface ChipFilterBarProps<K extends string> {
  chips: Chip<K>[];
  value: K;
  onChange: (key: K) => void;
  /** Opens the other filters (FilterSheet); the number of them in use beside it. */
  onFilter?: () => void;
  filtersOn?: number;
  label: string;
  className?: string;
  /** After the filter button: the page's ⋯ (its other tools). */
  end?: React.ReactNode;
}

/** A chip: one row's single choice, here and in the filter sheet. */
export function chipClass(on: boolean) {
  return cn(
    'inline-flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-[0.875rem] font-extrabold transition-colors motion-reduce:transition-none',
    on ? 'border-brand bg-brand text-white' : 'border-border bg-surface text-content-muted active:bg-brand/10',
  );
}

/**
 * seen-mobile-first-task.md, rule 3 (docs/responsive/specs/mobile-list.md): a list's main filter as one row
 * of chips that slides sideways, with no scrollbar and a fade at its edge, and the filter button fixed at
 * its end for the rest. It sticks under the top bar.
 */
export function ChipFilterBar<K extends string>({ chips, value, onChange, onFilter, filtersOn = 0, label, className, end }: ChipFilterBarProps<K>) {
  const { t } = useTranslation();
  return (
    <div data-chip-bar className={cn('sticky top-[calc(3.25rem+env(safe-area-inset-top))] z-20 flex items-center bg-surface-muted lg:hidden', className)}>
      <div
        role="radiogroup"
        aria-label={label}
        className="flex min-w-0 flex-1 gap-2 overflow-x-auto py-1 pe-6 [mask-image:linear-gradient(to_left,transparent,#000_1.5rem)] [scrollbar-width:none] rtl:[mask-image:linear-gradient(to_right,transparent,#000_1.5rem)] [&::-webkit-scrollbar]:hidden"
      >
        {chips.map((chip) => (
          <button key={chip.key} type="button" role="radio" aria-checked={chip.key === value} onClick={() => onChange(chip.key)} className={chipClass(chip.key === value)}>
            {chip.label}
            {chip.count !== undefined && (
              <span className={cn('rounded-full px-1.5 text-[0.75rem] tabular-nums', chip.key === value ? 'bg-white/20' : 'bg-content/5')}>{chip.count}</span>
            )}
          </button>
        ))}
      </div>
      {onFilter && (
        <button
          type="button"
          onClick={onFilter}
          aria-label={filtersOn ? t('mobile.filter_on', { count: filtersOn }) : t('mobile.filter')}
          className="relative ms-1 grid h-11 w-11 shrink-0 place-items-center rounded-full border border-brand/30 bg-brand/10 text-brand"
        >
          <SlidersHorizontal size={18} aria-hidden />
          {filtersOn > 0 && <span aria-hidden className="absolute -top-0.5 -end-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-brand px-1 text-[0.6875rem] font-black text-white">{filtersOn}</span>}
        </button>
      )}
      {end}
    </div>
  );
}
