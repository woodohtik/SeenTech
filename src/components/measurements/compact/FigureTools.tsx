import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { LayoutGrid, Plus } from 'lucide-react';
import { isRtlLang } from '../../../lib/direction';

/**
 * «رسومي» on a computer (seen-piece-measure-fit-screen-task.md, phase 3-أ,
 * item 7): the preferences have no box of their own there, so what its
 * heading held sits in the measurements' top line, beside the unit --
 * «التفضيلات (العدد)», «عرض كل الخيارات», and «إضافات وتطريز», which opens a
 * small box with the piece's two free fields (the same fields, kept as they
 * are typed).
 */
export function FigureTools({ count, onAll, extras, extrasFilled }: {
  /** The chosen preferences; left out when the thobe has no parts to choose. */
  count?: number;
  onAll?: () => void;
  /** The fields of «إضافات وتطريز»; left out: no button. */
  extras?: React.ReactNode;
  /** One of them has something typed: the button says so. */
  extrasFilled?: boolean;
}) {
  const { t } = useTranslation();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const button = 'inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-[10px] border border-border bg-surface px-3 text-sm font-bold text-brand hover:border-brand';
  return (
    <div data-figure-tools="" className="flex min-w-0 shrink-0 items-center gap-2">
      {count !== undefined && <span data-prefs-count={count} className="shrink-0 text-sm font-bold text-content-muted">{t('orders.fit.prefs_short', { count })}</span>}
      {count !== undefined && onAll && (
        <button type="button" onClick={onAll} aria-haspopup="dialog" data-prefs-all="" className={button}>
          <LayoutGrid size={16} aria-hidden="true" />
          {t('measurements.style_tap.show_all')}
        </button>
      )}
      {extras && (
        <button type="button" onClick={(e) => { const el = e.currentTarget; setAnchor((a) => (a ? null : el)); }} aria-haspopup="dialog" aria-expanded={!!anchor}
          data-extras-button="" data-has-extras={extrasFilled ? '' : undefined} className={`${button} relative`}>
          <Plus size={16} aria-hidden="true" />
          {t('orders.fit.extras_button')}
          {extrasFilled && <span aria-hidden="true" className="absolute end-1 top-1 size-[7px] rounded-full bg-brand" />}
        </button>
      )}
      {anchor && <ExtrasBox anchor={anchor} onClose={() => { anchor.focus(); setAnchor(null); }}>{extras}</ExtrasBox>}
    </div>
  );
}

const WIDTH = 300;

/** The small box under its button. Closed by «تم», Esc or a press outside; what was typed is already the piece's. */
function ExtrasBox({ anchor, onClose, children }: { anchor: HTMLElement; onClose: () => void; children: React.ReactNode }) {
  const { t, i18n } = useTranslation();
  const box = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    const r = anchor.getBoundingClientRect();
    setAt({ left: Math.max(8, Math.min(r.left + r.width / 2 - WIDTH / 2, window.innerWidth - WIDTH - 8)), top: r.bottom + 6 });
  }, [anchor]);
  useEffect(() => { if (at) box.current?.querySelector('input')?.focus(); }, [at]);

  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useEffect(() => {
    const outside = (e: PointerEvent) => {
      const target = e.target as Node;
      // A press on the button itself is the button's (it closes the box); one in a window opened from the box
      // («إضافات أخرى»'s photos, seen-order-inline-customer-task.md) is that window's.
      const elsewhere = (target as Element).closest?.('[role="dialog"]');
      if (box.current && !box.current.contains(target) && !anchor.contains(target) && !(elsewhere && elsewhere !== box.current)) close.current();
    };
    document.addEventListener('pointerdown', outside, true);
    return () => document.removeEventListener('pointerdown', outside, true);
  }, [anchor]);

  if (!at) return null;
  return createPortal(
    <div ref={box} role="dialog" aria-label={t('orders.fit.extras_button')} data-extras-box="" dir={isRtlLang(i18n.language) ? 'rtl' : 'ltr'}
      className="fixed z-[120] flex flex-col gap-2 rounded-xl border border-border bg-surface p-3 text-start shadow-[var(--seen-shadow-float)]"
      style={{ left: at.left, top: at.top, width: WIDTH }}
      onKeyDown={(e) => {
        // Esc closes the box only; the page under it stays (it goes back on Esc with nothing open).
        // An Esc in a window opened from the box reaches here through React's tree: it is that window's.
        if (e.key === 'Escape' && box.current?.contains(e.target as Node)) { e.preventDefault(); e.stopPropagation(); onClose(); }
      }}>
      {children}
      <button type="button" onClick={onClose} className="min-h-11 self-end rounded-xl bg-brand px-5 text-sm font-bold text-white hover:bg-brand/90">
        {t('measurements.style_tap.done')}
      </button>
    </div>,
    document.body,
  );
}

export default FigureTools;
