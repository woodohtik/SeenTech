import React from 'react';
import { useTranslation } from 'react-i18next';
import { localeOf } from '../../../lib/direction';
import { cn } from '../../../lib/utils';

/* seen-assistant-admin-task.md, phase 2: the pieces every tab of the assistant centre is made of. */

export function Card({ title, action, children, className }: { title?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn('bg-surface rounded-2xl border border-border p-4 main-640:p-5 space-y-3 min-w-0', className)}>
      {(title || action) && (
        <div className="flex items-start justify-between gap-3 flex-wrap">
          {title && <h3 className="text-base font-black text-content">{title}</h3>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export interface KpiItem { label: string; value: React.ReactNode; note?: React.ReactNode }
export function Kpis({ items }: { items: KpiItem[] }) {
  return (
    <div className="grid grid-cols-2 main-900:grid-cols-4 gap-3">
      {items.map((k) => (
        <div key={k.label} className="bg-surface rounded-2xl border border-border p-4 min-w-0">
          <p className="text-sm font-bold text-content-muted">{k.label}</p>
          <p className="text-xl main-640:text-2xl font-black text-content tabular-nums break-words">{k.value}</p>
          {k.note && <div className="text-sm text-content-muted font-medium mt-0.5">{k.note}</div>}
        </div>
      ))}
    </div>
  );
}

/** Horizontal bars, longest first as given; the value at the end. */
export function Bars({ items, format, empty }: { items: [string, number][]; format: (v: number) => string; empty?: string }) {
  const max = Math.max(...items.map((i) => i[1]), 0);
  if (!items.length || max <= 0) return <p className="text-sm text-content-muted font-medium">{empty}</p>;
  return (
    <ul className="space-y-2.5">
      {items.map(([label, v]) => (
        <li key={label} className="grid grid-cols-[minmax(0,7rem)_1fr_auto] main-640:grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-2.5">
          <span className="text-sm font-bold text-content truncate" title={label}>{label}</span>
          <span className="h-3 rounded bg-surface-muted overflow-hidden" aria-hidden>
            <span className="block h-full rounded bg-brand" style={{ width: `${Math.max(2, (v / max) * 100)}%` }} />
          </span>
          <span className="text-sm font-black text-content tabular-nums">{format(v)}</span>
        </li>
      ))}
    </ul>
  );
}

export function Alert({ tone, title, children }: { tone: 'warn' | 'red' | 'info'; title?: string; children: React.ReactNode }) {
  return (
    <div role={tone === 'red' ? 'alert' : 'status'} className={cn('flex gap-3 items-start rounded-2xl border p-3.5 text-sm font-medium',
      tone === 'red' ? 'border-danger/40 bg-[var(--seen-danger-bg)] text-content' : tone === 'warn' ? 'border-warning/40 bg-[var(--seen-warning-bg)] text-content' : 'border-border bg-surface text-content')}>
      {title && <b className={cn('shrink-0 font-black', tone === 'red' ? 'text-danger' : tone === 'warn' ? 'text-warning' : 'text-content')}>{title}</b>}
      <span className="min-w-0">{children}</span>
    </div>
  );
}

/** Numbers and money as the page shows them: riyals from dollars at the platform's rate. */
export function useFormat(rate: number) {
  const { t, i18n } = useTranslation();
  const locale = localeOf(i18n.language);
  const num = (v: number, digits = 0) => new Intl.NumberFormat(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(Number.isFinite(v) ? v : 0);
  const sar = (usd: number) => t('saas.assistant_centre.money.sar', { v: num(usd * rate, 2) });
  const usd = (v: number, digits = 2) => t('saas.assistant_centre.money.usd', { v: num(v, digits) });
  const halala = (usd: number) => t('saas.assistant_centre.money.halala', { v: num(usd * rate * 100, 2) });
  const tokens = (v: number) => (v >= 1e6 ? t('saas.assistant_centre.cost.million', { v: num(v / 1e6, 2) }) : num(v));
  const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  return { num, sar, usd, halala, tokens, day, locale };
}

export const inputClass = 'w-full bg-surface border border-border rounded-xl px-3 h-11 text-sm font-semibold text-content outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand';
export const buttonClass = 'inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl border border-border bg-surface text-sm font-black text-content hover:bg-surface-muted disabled:opacity-50';
export const primaryClass = 'inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl bg-brand text-white text-sm font-black hover:bg-brand/90 disabled:opacity-50';
