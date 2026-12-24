/**
 * The frame of Salem's inventory cards (seen-salem-actions-inventory-task.md, phase 3): the same look as
 * the data cards (DataCard's CardFrame), with a row of buttons or the outcome under it.
 */
import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { cn } from '../../../lib/utils';
import { isRtlLang } from '../../../lib/direction';
import { CurrencySymbol } from '../../CurrencySymbol';

export function ActionFrame({ icon, title, children, footer }: { icon: React.ReactNode; title: string; children: React.ReactNode; footer: React.ReactNode }) {
  return (
    <section className="rounded-[6px] overflow-hidden border-s-4 border-[var(--sc-accent,var(--brand))] bg-[var(--sc-card,var(--surface))] text-[15px] leading-[1.65] text-[var(--sc-ink,var(--content))]">
      <header className="flex items-center gap-2 px-4 py-3 border-b border-[var(--sc-line,var(--surface-muted))]">
        <span className="shrink-0 text-content-muted" aria-hidden="true">{icon}</span>
        <h4 className="m-0 font-sans text-[15px] font-semibold truncate">{title}</h4>
      </header>
      {children}
      <footer className="flex flex-wrap items-center gap-2 px-3 py-2 border-t border-[var(--sc-line,var(--surface-muted))]">{footer}</footer>
    </section>
  );
}

/** Label and value rows; an empty value is not shown. */
export function Fields({ rows }: { rows: Array<[string, React.ReactNode]> }) {
  return (
    <dl className="m-0 px-4 py-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
      {rows.map(([label, value]) => (
        <React.Fragment key={label}>
          <dt className="text-sm text-[var(--sc-muted,var(--content-muted))]">{label}</dt>
          <dd className="m-0 font-medium min-w-0 break-words">{value}</dd>
        </React.Fragment>
      ))}
    </dl>
  );
}

export function Amount({ value }: { value: number }) {
  const rtl = isRtlLang(useTranslation().i18n.language);
  const sign = <CurrencySymbol className="h-[0.7em] w-auto shrink-0 self-center text-content-muted" />;
  const text = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(value);
  return (
    <span className="inline-flex items-baseline gap-1.5 whitespace-nowrap tabular-nums" dir={rtl ? 'rtl' : 'ltr'}>
      {!rtl && sign}<span>{text}</span>{rtl && sign}
    </span>
  );
}

export function ActionButton({ primary, className, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { primary?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        'min-h-11 px-4 rounded-[12px] text-[15px] font-semibold disabled:opacity-50 disabled:cursor-not-allowed',
        primary ? 'bg-brand text-white hover:bg-brand/90' : 'text-brand hover:bg-surface-muted',
        className,
      )}
    />
  );
}

/** «انضاف ✓» and the link to the inventory screen. */
export function SavedLine({ text, onNavigate }: { text: string; onNavigate?: () => void }) {
  const { t } = useTranslation();
  return (
    <>
      <span className="px-2 font-semibold text-success" role="status">{text}</span>
      <Link to="/inventory" onClick={onNavigate} className="ms-auto inline-flex items-center min-h-11 px-3 rounded-[12px] font-semibold text-brand hover:bg-surface-muted">
        {t('ai.inventory.open_inventory')}
      </Link>
    </>
  );
}
