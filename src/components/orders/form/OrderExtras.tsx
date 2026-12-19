import React from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarHeart, Image as ImageIcon, StickyNote, Zap } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { VoiceMicButton } from '../../ui/VoiceMicButton';
import { OrderImagesField, type OrderImagesFieldProps } from '../OrderImagesField';
import { inputClass } from './formClasses';
import { OrderWindow } from './OrderWindow';

/**
 * The new order's notes and photos (seen-quick-start-and-no-scroll-order-task.md,
 * phase 3 item 5, question 5): two small buttons that open a window -- under
 * the payment card on a computer, two icons in the page's top line on a phone.
 * A women's shop's occasion joins them where the top strip has no room for it.
 * Each button says what is behind it: «صور (2)», a dot on the notes.
 */
export type OrderExtra = 'notes' | 'images' | 'occasion';

export function OrderExtraButtons({ variant, hasNotes, imageCount, occasion, onOpen }: {
  /** `row`: named buttons side by side. `icons`: 48px icons for the top line. */
  variant: 'row' | 'icons';
  hasNotes: boolean;
  imageCount: number;
  /** A women's shop, where the occasion is not on the strip: whether one is set. */
  occasion?: { set: boolean };
  onOpen: (what: OrderExtra) => void;
}) {
  const { t } = useTranslation();
  const icons = variant === 'icons';
  const items: Array<{ key: OrderExtra; label: string; icon: typeof StickyNote; mark: boolean; say?: string }> = [
    ...(occasion ? [{ key: 'occasion' as const, label: t('orders.fit.occasion'), icon: CalendarHeart, mark: occasion.set }] : []),
    { key: 'notes', label: t('common.notes'), icon: StickyNote, mark: hasNotes, say: hasNotes ? t('orders.fit.has_notes') : undefined },
    { key: 'images', label: imageCount > 0 ? t('orders.fit.images_count', { count: imageCount }) : t('orders.fit.images'), icon: ImageIcon, mark: imageCount > 0 },
  ];
  return (
    <div data-order-extras={variant} className={cn(icons ? 'flex shrink-0 items-center gap-1.5' : 'grid auto-cols-fr grid-flow-col gap-2')}>
      {items.map(({ key, label, icon: Icon, mark, say }) => (
        <button key={key} type="button" onClick={() => onOpen(key)} aria-haspopup="dialog" data-order-extra={key}
          aria-label={icons || say ? [label, say].filter(Boolean).join(': ') : undefined} title={icons ? label : undefined}
          className={cn('relative flex min-h-12 min-w-0 items-center justify-center gap-2 rounded-xl border border-border bg-surface text-sm font-bold text-content hover:border-brand hover:text-brand',
            icons ? 'size-12' : 'px-3')}>
          <Icon size={18} aria-hidden="true" className="shrink-0" />
          {!icons && <span className="truncate">{label}</span>}
          {mark && <span aria-hidden="true" className={cn('size-2 rounded-full bg-brand', icons && 'absolute end-2 top-2')} />}
        </button>
      ))}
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

/** The dot on «ملاحظات»: either of its two fields written in. */
export function hasOrderNotes(values: { notes?: string; invoiceNote?: string }): boolean {
  return !!String(values.notes || '').trim() || !!String(values.invoiceNote || '').trim();
}

/**
 * The order's notes: the operator's (instructions for the tailor, never printed for the customer) and the
 * note on the invoice (seen-order-invoice-note-task.md), each named with who sees it, each with the
 * microphone where the browser has one; for a trial shop, «بيانات تجريبية» under them.
 */
export function OrderNotesWindow({ open, onClose, register, invoiceNote, onVoice }: {
  open: boolean;
  onClose: () => void;
  register: (path: any) => any;
  /** The note on the invoice as typed, for its counter. */
  invoiceNote?: string;
  /** Given where speech is supported: what was said, to add to that field. */
  onVoice?: (field: OrderNoteField, text: string) => void;
}) {
  const { t } = useTranslation();
  const count = String(invoiceNote || '').length;
  return (
    <OrderWindow open={open} onClose={onClose} title={t('orders.invoice_note.window_title')} keepMounted name="notes">
      <div className="space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <label htmlFor="order-notes" className="text-sm font-bold text-content">{t('orders.invoice_note.operator')}</label>
          <span id="order-notes-hint" className="text-sm font-semibold text-content-muted">{t('orders.invoice_note.operator_hint')}</span>
        </div>
        <div className="relative">
          <textarea id="order-notes" {...register('notes')} aria-describedby="order-notes-hint" placeholder={t('orders.additional_instructions')}
            className={cn(inputClass, 'h-28 resize-none pe-10')} />
          {onVoice && <div className="absolute end-2 top-2"><VoiceMicButton onResult={(text: string) => onVoice('notes', text)} /></div>}
        </div>
      </div>
      <div className="space-y-2" data-invoice-note-field>
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <label htmlFor="order-invoice-note" className="text-sm font-bold text-content">{t('orders.invoice_note.label')}</label>
          <span id="order-invoice-note-hint" className="text-sm font-semibold text-brand">{t('orders.invoice_note.hint')}</span>
        </div>
        <div className="relative">
          <textarea id="order-invoice-note" {...register('invoiceNote')} rows={2} maxLength={INVOICE_NOTE_MAX}
            aria-describedby="order-invoice-note-hint order-invoice-note-count" placeholder={t('orders.invoice_note.placeholder')}
            className={cn(inputClass, 'resize-none border-brand/30 bg-brand/5 pe-10')} />
          {onVoice && <div className="absolute end-2 top-2"><VoiceMicButton onResult={(text: string) => onVoice('invoiceNote', text)} /></div>}
        </div>
        <p id="order-invoice-note-count" data-invoice-note-count className="text-left text-sm tabular-nums text-content-muted" dir="ltr">
          {t('orders.invoice_note.counter', { count })}
        </p>
      </div>
      {/* The whole strip toggles it: a 48px target (seen-responsive-layout-task.md Phase 5). */}
      <label htmlFor="order-is-test" data-test-tool className="flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl border border-warning/20 bg-warning/10 p-3">
        <input type="checkbox" id="order-is-test" {...register('isTest')} className="h-5 w-5 rounded border-border text-brand focus:ring-brand" />
        <span className="flex items-center gap-2 text-sm font-bold text-warning"><Zap size={16} aria-hidden="true" />{t('common.test_data')}</span>
      </label>
    </OrderWindow>
  );
}

/** The photos: the same field as before, alive while the window is closed (a photo may still be uploading). */
export function OrderImagesWindow({ open, onClose, ...field }: { open: boolean; onClose: () => void } & OrderImagesFieldProps) {
  const { t } = useTranslation();
  return (
    <OrderWindow open={open} onClose={onClose} title={t('orders.illustration_images')} keepMounted name="images">
      <OrderImagesField {...field} />
    </OrderWindow>
  );
}
