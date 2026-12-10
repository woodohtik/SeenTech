import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { FileDown, Printer, Ruler } from 'lucide-react';
import { cn } from '../../lib/utils';
import type { Order } from '../../types';
import type { MeasurementUnit } from '../../utils/measurementUnits';
import type { SheetPieceInput } from '../printing/measurementSheetExport';
import { useMeasurementSheetExport } from '../measurements/useMeasurementSheetExport';

/**
 * «ورقة المقاسات» on each row of the orders list (seen-order-sheet-untaxed-invoice-task.md,
 * question 6): a ruler after the quick print, a small menu «طباعة» and «PDF»
 * making the same sheet as the order's details (useMeasurementSheetExport).
 * An order with no measurements: dimmed, «ما فيه مقاسات لهذا الطلب», and nothing happens.
 * `variant`: the phone's 40px bordered button or the computer's. The menu
 * sits on the page (a portal), so the next order's card never covers it. It
 * closes with a press outside it or Escape, with no layer over the page
 * (scripts/modalRatchet.test.ts). A scroll or resize moves it with the ruler:
 * the scroll that brings the ruler into view can come just after the press.
 */
const MENU_WIDTH = 160;
const MENU_HEIGHT = 104;

function menuPlace(button: HTMLElement): React.CSSProperties {
  const r = button.getBoundingClientRect();
  const rtl = getComputedStyle(button).direction === 'rtl';
  const left = Math.min(Math.max(8, rtl ? r.left : r.right - MENU_WIDTH), window.innerWidth - MENU_WIDTH - 8);
  const below = r.bottom + 4 + MENU_HEIGHT <= window.innerHeight;
  return { position: 'fixed', left, width: MENU_WIDTH, ...(below ? { top: r.bottom + 4 } : { bottom: window.innerHeight - r.top + 4 }) };
}
const SIZE = {
  mobile: 'min-w-[40px] min-h-[40px] border border-border/40',
  desktop: 'p-2',
};

export default function OrderSheetButton({ order, pieces, unit, variant = 'desktop' }: {
  order: Order; pieces: readonly SheetPieceInput[]; unit: MeasurementUnit; variant?: 'mobile' | 'desktop';
}) {
  const { t } = useTranslation();
  const { busy, run } = useMeasurementSheetExport();
  const [open, setOpen] = useState<React.CSSProperties | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const isOpen = !!open;
  useEffect(() => {
    if (!isOpen) return;
    const outside = (e: Event) => {
      const at = e.target as Node;
      if (!menuRef.current?.contains(at) && !buttonRef.current?.contains(at)) setOpen(null);
    };
    const follow = () => setOpen((v) => (v && buttonRef.current ? menuPlace(buttonRef.current) : v));
    document.addEventListener('pointerdown', outside, true);
    window.addEventListener('scroll', follow, true);
    window.addEventListener('resize', follow);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      window.removeEventListener('scroll', follow, true);
      window.removeEventListener('resize', follow);
    };
  }, [isOpen]);
  const empty = pieces.length === 0;
  const label = t(empty ? 'measurement_sheet.no_measurements' : 'measurement_sheet.button');

  const go = (mode: 'pdf' | 'print') => {
    setOpen(null);
    void run(mode, { kind: 'filled', pieces, customerName: order.customerName, orderNumber: order.orderNumber, unit });
  };
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();

  return (
    <div className="relative" onClick={stop} onKeyDown={(e) => { if (e.key === 'Escape') setOpen(null); }}>
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        title={label}
        aria-disabled={empty || undefined}
        aria-haspopup={empty ? undefined : 'menu'}
        aria-expanded={empty ? undefined : !!open}
        aria-busy={!!busy || undefined}
        onClick={() => { if (!empty && !busy) setOpen((v) => (v || !buttonRef.current ? null : menuPlace(buttonRef.current))); }}
        className={cn(
          'flex items-center justify-center rounded-xl transition-all', SIZE[variant],
          empty ? 'text-content-muted/50 opacity-40 cursor-not-allowed' : 'text-content-muted hover:text-brand hover:bg-brand/10',
          busy && 'animate-pulse',
        )}
      >
        <Ruler size={variant === 'mobile' ? 16 : 18} />
      </button>
      {open && createPortal(
        <div ref={menuRef} onClick={stop} onKeyDown={(e) => { if (e.key === 'Escape') setOpen(null); }}>
          <div role="menu" aria-label={label} style={open} className="z-[61] rounded-xl border border-border bg-surface p-1 shadow-lg">
            <button type="button" role="menuitem" onClick={() => go('print')}
              className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-sm font-bold text-content hover:bg-brand/10">
              <Printer size={16} aria-hidden="true" />{t('measurement_sheet.print')}
            </button>
            <button type="button" role="menuitem" onClick={() => go('pdf')}
              className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-sm font-bold text-content hover:bg-brand/10">
              <FileDown size={16} aria-hidden="true" />{t('measurement_sheet.pdf')}
            </button>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
