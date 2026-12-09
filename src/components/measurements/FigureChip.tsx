import React from 'react';
import { TriangleAlert } from 'lucide-react';
import { cn } from '../../lib/utils';
import { useGuardField } from './guard/MeasureGuard';

/**
 * A measurement's box on the thobe (seen-figure-template-thobe-redesign-task.md,
 * design: «الخانة على الثوب»): its number and name on top, the value under
 * them, typed straight in. Centred on its place; 104 to 150 wide by its name
 * (figureLayout.chipSize), the name never cut. Empty, filled, active (the
 * focus ring, name and number in blue), missing and required (red), read
 * only (a light border, the value as text, «—» when empty). A dot when the
 * measurement has a note (written in the bar under the drawing).
 * Not MeasurementFieldCard: the data view keeps that one.
 */
export interface FigureChipProps {
  fieldKey: string;
  inputId: string;
  slot: number;
  label: string;
  /** Centre and size, in px on the drawing's box. */
  x: number; y: number; w: number; h: number;
  value: string;
  filled: boolean;
  required?: boolean;
  missing?: boolean;
  hasNote?: boolean;
  readOnly?: boolean;
  /** Read only, nothing written: «—», or nothing (a blank paper box to write in). */
  emptyText?: string;
  inputRef?: (el: HTMLInputElement | null) => void;
  onFocus?: () => void;
  onChange?: (text: string) => void;
  onBlur?: () => void;
  onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
}

export default function FigureChip(p: FigureChipProps) {
  // seen-measure-guard-task.md: an unusual number makes the box amber, with ⚠ in its number's place (no room added).
  const guard = useGuardField(p.fieldKey, !!p.missing);
  const warned = guard.warned && !p.readOnly;
  return (
    <div
      data-figure-chip=""
      data-field={p.fieldKey}
      className={cn(
        'group absolute flex -translate-x-1/2 -translate-y-1/2 flex-col rounded-[8px] border bg-surface px-1.5 pb-1 pt-0.5',
        'transition-[border-color,box-shadow] duration-150 motion-reduce:transition-none',
        'focus-within:z-10 focus-within:border-[var(--seen-blue-600)] focus-within:shadow-[var(--seen-shadow-focus)]',
        p.readOnly ? 'border-[var(--seen-neutral-200)]'
          : p.missing ? 'border-[var(--seen-danger-fg)]'
            : warned ? 'border-warning bg-[var(--seen-warning-bg)]'
            : p.filled ? 'border-[var(--seen-ink-900)]' : 'border-[var(--seen-neutral-500)]',
      )}
      style={{ left: p.x, top: p.y, width: p.w, minHeight: p.h }}
      dir="auto"
    >
      <label htmlFor={p.inputId} className="flex items-center justify-center gap-1 text-center text-sm font-medium leading-[18px] text-[var(--seen-neutral-600)] group-focus-within:text-[var(--seen-blue-600)]">
        {warned
          ? <TriangleAlert aria-hidden="true" data-guard-chip={p.fieldKey} size={18} className="shrink-0 text-warning" />
          : <span aria-hidden="true" className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[var(--seen-wash)] px-1 text-sm font-semibold leading-none text-content tabular-nums group-focus-within:bg-[var(--seen-blue-600)] group-focus-within:text-white">{p.slot}</span>}
        <span className="break-words">{p.label}</span>
        {p.required && <span aria-hidden="true" className="text-danger">*</span>}
      </label>
      {p.readOnly ? (
        <output id={p.inputId} dir="ltr" className={cn('block h-7 text-center text-lg font-semibold leading-7 tabular-nums', p.filled ? 'text-content' : 'text-[var(--seen-neutral-500)]')}>
          {p.value || (p.emptyText ?? '—')}
        </output>
      ) : (
        <input
          id={p.inputId}
          ref={p.inputRef}
          type="text" inputMode="decimal" enterKeyHint="next" dir="ltr" autoComplete="off"
          aria-required={p.required || undefined}
          aria-invalid={p.missing || undefined}
          {...guard.inputProps}
          value={p.value}
          placeholder="—"
          onFocus={(e) => { p.onFocus?.(); guard.onFocus(e.currentTarget.closest<HTMLElement>('[data-figure-chip]') ?? e.currentTarget); }}
          onChange={(e) => p.onChange?.(e.target.value)}
          onBlur={p.onBlur}
          onKeyDown={p.onKeyDown}
          className="h-7 min-h-0 w-full min-w-0 border-0 bg-transparent p-0 text-center text-lg font-semibold text-content tabular-nums outline-none placeholder:text-[var(--seen-neutral-200)]"
        />
      )}
      {p.hasNote && <span aria-hidden="true" className="absolute -top-1 end-1 size-2 rounded-full bg-[var(--seen-blue-600)]" />}
      {warned && guard.why}
    </div>
  );
}
