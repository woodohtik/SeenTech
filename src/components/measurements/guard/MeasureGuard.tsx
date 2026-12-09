import React, { createContext, useContext, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { isRtlLang } from '../../../lib/direction';
import { TriangleAlert } from 'lucide-react';
import { cn } from '../../../lib/utils';
import type { MeasureGuard } from './useMeasureGuard';
import { GuardDialog, GuardPopover } from './GuardWindows';

/**
 * How a screen's measurement fields show the guard (seen-measure-guard-task.md,
 * phase 2): a field with a warning is amber, border and background, with a ⚠
 * inside it on its start side (the number moves over a little; the field is
 * no wider and no taller), aria-invalid and its reasons for a screen reader.
 * Pressing ⚠, or going into the field, opens its small window. A screen with
 * no guard (the template settings' preview) shows none of it.
 */
const GuardContext = createContext<MeasureGuard | null>(null);

export function useGuard(): MeasureGuard | null {
  return useContext(GuardContext);
}

/** The guard of the fields under it, and its two windows. */
export function MeasureGuardProvider({ guard, children }: { guard: MeasureGuard; children: React.ReactNode }) {
  // «رجوع للتعديل»: the first unusual field (the compact view turns to its page first).
  const want = guard.want;
  useEffect(() => {
    if (!want) return;
    const id = requestAnimationFrame(() => {
      document.querySelector<HTMLElement>(`[data-guard-field="${want}"]`)?.focus();
      guard.wanted();
    });
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when a field is asked for
  }, [want]);
  return (
    <GuardContext.Provider value={guard}>
      {children}
      {guard.pop && guard.shown[guard.pop.key] && <GuardPopover guard={guard} at={guard.pop} />}
      {guard.asking && <GuardDialog guard={guard} />}
    </GuardContext.Provider>
  );
}

export const guardDescId = (key: string) => `guard-why-${key}`;

/**
 * What one field takes from the guard: its marks and its handlers. `invalid`:
 * the field is already marked (a required one left empty), which comes first.
 */
export function useGuardField(key: string, invalid = false) {
  const guard = useGuard();
  const { i18n } = useTranslation();
  return guardField(guard, key, invalid, isRtlLang(i18n.language));
}

/** The same, for fields drawn in a list (the «رسومي» boxes): the screen's guard given once. */
export function guardField(guard: MeasureGuard | null, key: string, invalid: boolean, rtl: boolean) {
  const warned = !!guard?.shown[key]?.length;
  return {
    warned,
    /** Spread on the input. */
    inputProps: {
      'data-guard-field': key,
      ...(warned ? { 'aria-invalid': true as const, 'aria-describedby': guardDescId(key) } : {}),
    },
    /** On the input's class, last: amber, and room for ⚠ on the start side (the figure is typed left to right). */
    inputClass: warned ? cn(!invalid && 'border-warning', 'bg-[var(--seen-warning-bg)]', rtl ? 'pr-7' : 'pl-7') : '',
    /** Going into a field with a warning opens its window. */
    onFocus: (el: HTMLElement) => { if (warned) guard?.open(key, el); },
    /** In the input's box (relative), after the input. */
    mark: warned && guard ? <GuardMark guard={guard} k={key} /> : null,
    /** Its reasons for a screen reader only, where the box has no room for ⚠ in the field. */
    why: warned && guard ? <GuardWhy guard={guard} k={key} /> : null,
  };
}

function GuardWhy({ guard, k }: { guard: MeasureGuard; k: string }) {
  return <span id={guardDescId(k)} className="sr-only">{(guard.shown[k] ?? []).map((w) => w.message).join(' ')}</span>;
}

function GuardMark({ guard, k }: { guard: MeasureGuard; k: string }) {
  const { t } = useTranslation();
  return (
    <>
      <button type="button" tabIndex={-1} data-guard-mark={k} aria-label={t('measurements.guard.mark', { name: guard.labelOf(k) })}
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => guard.open(k, (e.currentTarget.parentElement as HTMLElement) ?? e.currentTarget)}
        className="absolute inset-y-0 start-0 grid w-7 place-items-center text-warning">
        <TriangleAlert size={16} aria-hidden="true" />
      </button>
      <GuardWhy guard={guard} k={k} />
    </>
  );
}

/**
 * Around a field drawn by a screen of its own (the thobe's and the women's «بيانات ورسم»): the same marks,
 * given to the input, with no room added.
 */
export function GuardSlot({ k, invalid = false, className = 'relative inline-flex shrink-0', children }: {
  k: string; invalid?: boolean; children: React.ReactElement<React.InputHTMLAttributes<HTMLInputElement>>;
  /** The box around the input (relative): as wide as the input, unless the input stretches. */
  className?: string;
}) {
  const g = useGuardField(k, invalid);
  const own = children.props;
  return (
    <span className={className}>
      {React.cloneElement(children, {
        ...g.inputProps,
        className: cn(own.className, g.inputClass),
        onFocus: (e: React.FocusEvent<HTMLInputElement>) => { own.onFocus?.(e); g.onFocus(e.currentTarget.parentElement ?? e.currentTarget); },
      })}
      {g.mark}
    </span>
  );
}

/** Beside «الوحدة»: how many measurements wait for a confirmation; nothing when none. */
export function GuardStatus({ className }: { className?: string }) {
  const guard = useGuard();
  const { t } = useTranslation();
  const count = guard?.pending.length ?? 0;
  return (
    <span role="status" data-guard-status={count} className={cn(count ? 'inline-flex' : 'hidden', 'shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[var(--seen-warning-bg)] px-2 text-sm font-bold text-warning', className)}>
      {count > 0 && <><TriangleAlert size={14} aria-hidden="true" />{t('measurements.guard.pending', { count })}</>}
    </span>
  );
}
