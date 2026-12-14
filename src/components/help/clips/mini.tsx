/**
 * The parts of a help clip's small screen (seen-help-clips-task.md, phase 1). Drawn with the
 * design tokens only -- no fixed colours -- so a clip follows the dark mode. Sizes are the
 * scene's own (356 x 210); the player scales the whole scene. `k` is the `data-k` a step points at.
 */
import React, { useEffect, useState } from 'react';
import { cn } from '../../../lib/utils';
import { useClipReducedMotion } from './ClipPlayer';

type Tone = 'brand' | 'info' | 'success' | 'warning' | 'danger';
const TONE: Record<Tone, string> = {
  brand: 'bg-brand/10 text-brand',
  info: 'bg-info/10 text-info',
  success: 'bg-[var(--seen-success-bg)] text-success',
  warning: 'bg-[var(--seen-warning-bg)] text-warning',
  danger: 'bg-[var(--seen-danger-bg)] text-danger',
};
const RING = 'ring-2 ring-info/50';

/** The scene's screen: its words at the drawing's size (the player scales the whole of it). */
export const MiniScreen = ({ children }: { children: React.ReactNode }) => <div className="relative h-full text-[11px]">{children}</div>;

/** A number, an amount, a phone: left to right inside the Arabic. */
export const Num = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <span dir="ltr" className={cn('[unicode-bidi:isolate]', className)}>{children}</span>
);

export function MiniTop({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-1.5 px-2.5 pt-2 pb-1.5">
      <b className="text-[12px] font-black">{title}</b>
      {children && <span className="ms-auto flex items-center gap-1">{children}</span>}
    </div>
  );
}

export function MiniButton({ k, primary, ring, className, children }: { k?: string; primary?: boolean; ring?: boolean; className?: string; children: React.ReactNode }) {
  return (
    <span data-k={k} className={cn('inline-flex h-[22px] shrink-0 items-center whitespace-nowrap rounded-md border px-2 text-[10px] font-bold transition-colors', primary ? 'border-brand bg-brand text-white' : 'border-border bg-surface text-content', ring && RING, className)}>
      {children}
    </span>
  );
}

export function MiniTabs({ k, ring, items }: { k?: string; ring?: boolean; items: { label: string; on?: boolean; k?: string }[] }) {
  return (
    <span data-k={k} className={cn('inline-flex w-fit gap-[3px] rounded-[7px] border border-border bg-surface p-[3px] transition-shadow', ring && RING)}>
      {items.map((it) => (
        <span key={it.label} data-k={it.k} className={cn('rounded-[5px] px-2 py-[3px] font-bold transition-colors', it.on ? 'bg-brand text-white' : 'text-content-muted')}>{it.label}</span>
      ))}
    </span>
  );
}

/** Letter by letter when `typed` (at once with «تقليل الحركة»). */
function useTyped(value: string, typed: boolean): string {
  const reduced = useClipReducedMotion();
  const [shown, setShown] = useState(value);
  useEffect(() => {
    if (!typed || reduced || !value) { setShown(value); return; }
    const chars = [...value];
    let i = 0;
    setShown('');
    const id = window.setInterval(() => {
      i += 1;
      setShown(chars.slice(0, i).join(''));
      if (i >= chars.length) window.clearInterval(id);
    }, 90);
    return () => window.clearInterval(id);
  }, [value, typed, reduced]);
  return shown;
}

export function MiniInput({ k, value = '', placeholder, focus, typed, ltr, caret, className }: { k?: string; value?: string; placeholder?: string; focus?: boolean; typed?: boolean; ltr?: boolean; caret?: boolean; className?: string }) {
  const shown = useTyped(value, !!typed);
  return (
    <span data-k={k} className={cn('flex h-[22px] min-w-0 items-center gap-1 rounded-md border bg-surface px-2 transition-colors', focus ? 'border-brand text-content shadow-[0_0_0_2px_color-mix(in_oklab,var(--color-brand)_18%,transparent)]' : 'border-border', className)}>
      <span dir={ltr ? 'ltr' : undefined} className={cn('min-w-0 flex-1 truncate', shown ? 'text-content' : 'text-content-muted')}>{shown || placeholder}</span>
      {caret && <span aria-hidden="true" className="text-[8px] text-content-muted">▾</span>}
    </span>
  );
}

export function MiniCard({ k, ring, className, children }: { k?: string; ring?: boolean; className?: string; children: React.ReactNode }) {
  return <div data-k={k} className={cn('rounded-lg border border-border bg-surface transition-shadow', ring && RING, className)}>{children}</div>;
}

export function MiniRow({ k, flash, className, children }: { k?: string; flash?: boolean; className?: string; children: React.ReactNode }) {
  return (
    <div data-k={k} className={cn('grid items-center gap-1.5 border-t border-border px-2 py-1.5 transition-colors first:border-t-0', flash && 'bg-brand/5', className)}>
      {children}
    </div>
  );
}

export function MiniPill({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return <span className={cn('w-fit whitespace-nowrap rounded-full px-[7px] py-px text-[9px] font-bold transition-colors', TONE[tone])}>{children}</span>;
}

export function MiniLabel({ children }: { children: React.ReactNode }) {
  return <div className="mb-0.5 text-[9px] text-content-muted">{children}</div>;
}

export function MiniMeasures({ items }: { items: { k?: string; label: string; value?: string; tone?: Tone }[] }) {
  return (
    <div className="grid grid-cols-4 gap-1">
      {items.map((m) => (
        <div key={m.label} data-k={m.k} className="rounded-[5px] border border-border bg-surface px-[5px] py-[3px]">
          <span className="block text-[8.5px] text-content-muted">{m.label}</span>
          <em className={cn('text-[11px] font-extrabold not-italic transition-colors', m.tone ? TONE[m.tone].split(' ').pop() : m.value ? 'text-brand' : 'text-content')}><Num>{m.value || '—'}</Num></em>
        </div>
      ))}
    </div>
  );
}

export function MiniChip({ k, on, children }: { k?: string; on?: boolean; children: React.ReactNode }) {
  return (
    <span data-k={k} className={cn('inline-flex h-5 shrink-0 items-center whitespace-nowrap rounded-full border px-[7px] text-[9.5px] font-bold transition-colors', on ? 'border-brand bg-brand/10 text-brand' : 'border-border bg-surface text-content')}>
      {children}
    </span>
  );
}

export function MiniKpi({ items }: { items: { k?: string; label: string; value: React.ReactNode; tone?: Tone; ring?: boolean }[] }) {
  return (
    <div className="grid grid-cols-3 gap-1.5">
      {items.map((it) => (
        <div key={it.label} data-k={it.k} className={cn('rounded-[7px] border border-border bg-surface p-1.5 transition-shadow', it.ring && RING)}>
          <span className="block truncate text-[9px] text-content-muted">{it.label}</span>
          <em className={cn('text-[12px] font-black not-italic', it.tone ? TONE[it.tone].split(' ').pop() : 'text-content')}>{it.value}</em>
        </div>
      ))}
    </div>
  );
}

export function MiniToast({ show, children }: { show?: boolean; children: React.ReactNode }) {
  return (
    <div className={cn('absolute start-1/2 top-2 z-10 whitespace-nowrap rounded-lg border border-success/30 bg-surface px-2.5 py-1 font-extrabold text-success shadow-md transition-all duration-300 motion-reduce:transition-none rtl:translate-x-1/2 ltr:-translate-x-1/2', show ? 'translate-y-0 opacity-100' : '-translate-y-7 opacity-0')}>
      {children}
    </div>
  );
}

export function MiniDropdown({ open, className, items }: { open?: boolean; className?: string; items: { k?: string; label: React.ReactNode; hl?: boolean }[] }) {
  return (
    <div className={cn('absolute z-10 rounded-[7px] border border-border bg-surface p-[3px] shadow-lg transition-all duration-200 motion-reduce:transition-none', open ? 'translate-y-0 opacity-100' : 'pointer-events-none -translate-y-1 opacity-0', className)}>
      {items.map((it, i) => (
        <div key={i} data-k={it.k} className={cn('rounded-[5px] px-2 py-1', it.hl && 'bg-brand/10')}>{it.label}</div>
      ))}
    </div>
  );
}

export function MiniWarn({ show, children }: { show?: boolean; children: React.ReactNode }) {
  return <span className={cn('rounded-[5px] px-1.5 py-0.5 text-[9px] font-bold transition-opacity', TONE.warning, show ? 'opacity-100' : 'opacity-0')}>{children}</span>;
}
