import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarHeart, MoreHorizontal } from 'lucide-react';
import { Icon } from '../../ui/Icon';
import { cn } from '../../../lib/utils';
import { OrderImagesField, type OrderImagesFieldProps } from '../OrderImagesField';
import { OrderWindow } from './OrderWindow';

/**
 * A women's shop's occasion where the top strip has no room for it (seen-quick-start-and-no-scroll-order-task.md,
 * phase 3 item 5): a button that opens its window -- named under the card, a 48px icon in the page's top line.
 * The notes and the photos are on the page now (OrderNotesPanel, seen-order-notes-photos-visible-task.md).
 */
export function OrderOccasionButton({ variant, set, onOpen }: { variant: 'row' | 'icons'; /** One is set: a dot. */ set: boolean; onOpen: () => void }) {
  const { t } = useTranslation();
  const icons = variant === 'icons';
  const label = t('orders.fit.occasion');
  return (
    <button type="button" onClick={onOpen} aria-haspopup="dialog" data-order-extra="occasion" aria-label={icons ? label : undefined} title={icons ? label : undefined}
      className={cn('relative flex min-h-12 min-w-0 shrink-0 items-center justify-center gap-2 rounded-xl border border-border bg-surface text-sm font-bold text-content hover:border-brand hover:text-brand',
        icons ? 'size-12' : 'px-3')}>
      <CalendarHeart size={18} aria-hidden="true" className="shrink-0" />
      {!icons && <span className="truncate">{label}</span>}
      {set && <span aria-hidden="true" className={cn('size-2 rounded-full bg-brand', icons && 'absolute end-2 top-2')} />}
    </button>
  );
}

/**
 * The page's ⋯ (seen-order-notes-photos-visible-task.md): «بيانات تجريبية», for a shop flagged for trials only --
 * the whole menu is a test tool, so no other shop sees the ⋯ at all. The box stays in the page while it is closed.
 */
export function OrderMoreMenu({ register }: { register: (path: any) => any }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [open]);
  return (
    <div ref={box} data-test-tool="" data-order-more="" className="relative shrink-0">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="order-more-menu" aria-label={t('orders.notes_panel.more')} title={t('orders.notes_panel.more')}
        className="grid size-12 place-items-center rounded-xl border border-border bg-surface text-content-muted hover:border-brand hover:text-brand">
        <MoreHorizontal size={20} aria-hidden="true" />
      </button>
      <div id="order-more-menu" hidden={!open} className="absolute end-0 top-full z-30 mt-1 w-64 rounded-2xl border border-border bg-surface p-2 shadow-lg">
        {/* The whole strip toggles it: a 48px target (seen-responsive-layout-task.md Phase 5). */}
        <label htmlFor="order-is-test" data-test-tool className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-warning/20 bg-warning/10 p-3">
          <input type="checkbox" id="order-is-test" {...register('isTest')} className="h-5 w-5 rounded border-border text-brand focus:ring-brand" />
          <span className="flex items-center gap-2 text-sm font-bold text-warning"><Icon name="seen-chalk" size={16} />{t('common.test_data')}</span>
        </label>
      </div>
    </div>
  );
}

/** seen-order-invoice-note-task.md: the note on the invoice is short; the database holds 200 at most. */
export const INVOICE_NOTE_MAX = 200;
export type OrderNoteField = 'notes' | 'invoiceNote';

/** What was said, after what is there; the note on the invoice stops at its 200. */
export function addSpoken(field: OrderNoteField, before: string | undefined, said: string): string {
  const text = [before, said].filter(Boolean).join(' ');
  return field === 'invoiceNote' ? text.slice(0, INVOICE_NOTE_MAX) : text;
}

/** The photos' window (a short page's camera): the same field as before, alive while closed (a photo may still be uploading). */
export function OrderImagesWindow({ open, onClose, ...field }: { open: boolean; onClose: () => void } & OrderImagesFieldProps) {
  const { t } = useTranslation();
  return (
    <OrderWindow open={open} onClose={onClose} title={t('orders.illustration_images')} keepMounted name="images">
      <OrderImagesField {...field} />
    </OrderWindow>
  );
}
