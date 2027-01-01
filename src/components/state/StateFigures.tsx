import React, { useEffect, useRef } from 'react';
import { SHOP_EXPORT_DAYS } from '../../legal/shopRetention';
import { cn } from '../../lib/utils';
import { CurrencySymbol } from '../CurrencySymbol';
import { SECOND } from './StateParts';

// Apart from StateParts.tsx, which ErrorBoundary brings into the app's first files: these wait for their own screens.

export const StateLinkButton = ({ children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement>) => <a className={SECOND} {...props}>{children}</a>;
export const STATE_LINK = 'inline-flex min-h-11 cursor-pointer items-center border-0 bg-transparent p-0 text-base font-medium text-brand no-underline hover:underline disabled:opacity-60';
export const StateLinks = ({ children, label }: { children: React.ReactNode; label: string }) => <nav aria-label={label} className="mt-0.5 flex flex-wrap gap-x-[22px] border-t border-border pt-2">{children}</nav>;

/** An amount without «.00»; the riyal sign is on its left in every language, as the brand has it. */
export const StatePrice = ({ amount, className, sign }: { amount: number; className?: string; sign: string }) => (
  <span dir="ltr" className={cn('seen-state-number inline-flex items-center tabular-nums', className)}>
    <CurrencySymbol className={sign} />{amount.toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(amount) ? 0 : 2, maximumFractionDigits: 2 })}
  </span>
);

/** The invoice comes out of the printer. */
export const StateSlip = ({ rows }: { rows: [string, React.ReactNode][] }) => (
  <div className="seen-state-slip"><dl>
    {rows.map(([k, v]) => <div key={k} className="flex justify-between gap-3 py-[5px]"><dt className="text-content-muted">{k}</dt><dd className="m-0 font-semibold text-content">{v}</dd></div>)}
  </dl></div>
);

const half = 'M38 6a32 32 0 0 1 0 64';
/** The days left of the SHOP_EXPORT_DAYS a locked shop is kept, counted down from all of them. */
export function KeepRing({ days, unit }: { days: number; unit: string }) {
  const number = useRef<HTMLSpanElement>(null);
  const first = useRef<SVGPathElement>(null);
  const second = useRef<SVGPathElement>(null);
  const left = Math.min(SHOP_EXPORT_DAYS, Math.max(0, days));
  useEffect(() => {
    // Two half circles turn into view: a transform, not a line being redrawn.
    const show = (p: number) => {
      const part = (left / SHOP_EXPORT_DAYS) * p;
      if (number.current) number.current.textContent = String(Math.round(SHOP_EXPORT_DAYS - (SHOP_EXPORT_DAYS - left) * p));
      if (first.current) first.current.style.transform = `rotate(${Math.min(part, 0.5) * 360 - 180}deg)`;
      if (second.current) { second.current.style.transform = `rotate(${Math.max(part, 0.5) * 360 - 180}deg)`; second.current.style.opacity = part > 0.5 ? '1' : '0'; }
    };
    if (typeof matchMedia !== 'function' || matchMedia('(prefers-reduced-motion: reduce)').matches) { show(1); return; }
    show(0);
    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const p = Math.min(1, Math.max(0, (now - start - 400) / 1300));
      show(1 - Math.pow(1 - p, 3));
      if (p < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [left]);
  const arc = { d: half, fill: 'none', stroke: 'var(--brand)', strokeWidth: 7, strokeLinecap: 'round' as const, style: { transformOrigin: '38px 38px', transform: 'rotate(-180deg)' } };
  return (
    <div className="relative size-[76px] flex-none">
      <svg width="76" height="76" viewBox="0 0 76 76" aria-hidden="true">
        <clipPath id="keep-first"><rect x="38" width="38" height="76" /></clipPath><clipPath id="keep-second"><rect width="38" height="76" /></clipPath>
        <circle cx="38" cy="38" r="32" fill="none" stroke="var(--border)" strokeWidth="7" />
        <g clipPath="url(#keep-first)"><path ref={first} {...arc} /></g><g clipPath="url(#keep-second)"><path ref={second} {...arc} /></g>
      </svg>
      <b className="absolute inset-0 grid place-content-center pt-1 text-center font-heading text-[25px]/none font-extrabold text-content"><span ref={number} className="seen-state-number">{left}</span><small className="block text-sm/[1.1] font-medium [font-family:var(--font-sans)]">{unit}</small></b>
    </div>
  );
}
