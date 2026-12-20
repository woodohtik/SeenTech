import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Camera } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { VoiceMicButton } from '../../ui/VoiceMicButton';
import { OrderImagesField, type OrderImagesFieldProps } from '../OrderImagesField';
import { INVOICE_NOTE_MAX, OrderImagesWindow, type OrderNoteField } from './OrderExtras';

/** The note for the customer counts once it nears its 200. */
const COUNT_FROM = 150;
/** The note for the customer's tint, opaque: written in on a short page, it lies over the payment box. */
const TINT = 'bg-[color-mix(in_srgb,var(--color-brand)_5%,var(--color-surface))]';

/**
 * The new order's notes and photos on the page, under the payment box (seen-order-notes-photos-visible-task.md):
 * «ملاحظة للمشغل» (never printed for the customer), «ملاحظة للعميل» (on the invoice), then the photos. No window.
 *
 *  - A tall page: each with its title, one line that grows with what is written up to five, the photos as
 *    a strip -- «إرفاق صورة» and a 44px picture each.
 *  - A short page (`compact`): one row -- both fields named by their placeholders, and a camera with the count
 *    that opens the photos window. A field written in grows over the page above it, the page does not move;
 *    left, it is one line again ending in «…».
 */
export function OrderNotesPanel({ compact, register, notes, invoiceNote, onVoice, images }: {
  compact: boolean;
  register: (path: any) => any;
  /** The two as typed (watch): the counter, and the fields' height where the browser cannot size them itself. */
  notes?: string;
  invoiceNote?: string;
  /** Given where speech is supported: what was said, to add to that field. */
  onVoice?: (field: OrderNoteField, text: string) => void;
  images: OrderImagesFieldProps;
}) {
  const { t } = useTranslation();
  const [photosOpen, setPhotosOpen] = useState(false);
  const count = String(invoiceNote || '').length;
  const counter = count >= COUNT_FROM && (
    <span id="order-invoice-note-count" data-invoice-note-count="" dir="ltr"
      className={cn('text-sm tabular-nums text-content-muted', compact && 'pointer-events-none absolute bottom-0 start-2 z-20 hidden rounded bg-surface px-1 peer-focus:block')}>
      {t('orders.invoice_note.counter', { count })}
    </span>
  );

  const field = (name: OrderNoteField) => {
    const operator = name === 'notes';
    const id = operator ? 'order-notes' : 'order-invoice-note';
    const label = t(operator ? 'orders.notes_panel.operator' : 'orders.notes_panel.customer');
    const hint = t(operator ? 'orders.notes_panel.operator_hint' : 'orders.notes_panel.customer_hint');
    const value = String((operator ? notes : invoiceNote) || '');
    return (
      <div className="min-w-0 flex-1" data-note-field={name}>
        {/* The title and who sees it: in sight on a tall page; for a screen reader only on a short one. */}
        <div className={cn('mb-0.5 flex h-5 items-baseline gap-1.5 leading-5', compact && 'sr-only')}>
          <label htmlFor={id} className={cn('text-sm font-extrabold text-content', compact && 'sr-only')}>{label}</label>
          <span id={`${id}-hint`} className={cn('text-sm font-semibold', operator ? 'text-content-muted' : 'text-brand')}>{hint}</span>
          {!operator && !compact && <span className="ms-auto">{counter}</span>}
        </div>
        {/* A short page: 38px (44 on a phone, a finger's size); the field lies over the page from its foot up. */}
        <div className={cn('relative', compact && 'h-[38px] max-[899px]:h-11')}>
          <textarea id={id} {...register(name)} rows={1} maxLength={operator ? undefined : INVOICE_NOTE_MAX}
            aria-describedby={operator ? `${id}-hint` : `${id}-hint${count >= COUNT_FROM ? ' order-invoice-note-count' : ''}`}
            placeholder={compact ? (operator ? label : t('orders.notes_panel.customer_placeholder')) : undefined}
            className={cn('peer block w-full resize-none rounded-xl border-[1.5px] text-base leading-5 text-content outline-none placeholder:text-content-muted focus:border-brand focus:ring-[3px] focus:ring-brand/15',
              operator ? 'border-border bg-surface' : cn('border-brand/30', TINT),
              compact
                ? cn('absolute inset-x-0 bottom-0 h-[38px] min-h-0 overflow-hidden whitespace-nowrap py-2 ps-2 pe-8 text-sm max-[899px]:h-11 max-[899px]:py-3 focus:z-10 focus:h-[110px] focus:overflow-auto focus:whitespace-normal focus:text-content focus:shadow-[0_12px_28px_-10px_rgba(14,42,66,0.35)] max-[899px]:focus:h-[110px]',
                  value && 'text-transparent')
                : 'max-h-[118px] min-h-10 py-[9px] ps-3 pe-10 [field-sizing:content]')} />
          {/* Left, it is one line ending in «…» (a textarea draws none itself): the text over it, out of the way of a press. */}
          {compact && value && (
            <span aria-hidden="true" data-note-rest="" className="pointer-events-none absolute inset-x-0 bottom-0 block truncate py-2 ps-2.5 pe-8 text-sm leading-5 text-content peer-focus:hidden max-[899px]:py-3">{value}</span>
          )}
          {onVoice && (
            <div className={cn('absolute z-20 grid place-items-center rounded-md', operator ? 'bg-surface' : TINT, compact ? 'end-0.5 top-1 h-[30px] w-7 max-[899px]:h-9' : 'end-1.5 top-1.5 size-7')}>
              <VoiceMicButton iconSize={compact ? 14 : 16} onResult={(text: string) => onVoice(name, text)} />
            </div>
          )}
          {!operator && compact && counter}
        </div>
      </div>
    );
  };

  return (
    <section aria-label={t('orders.notes_panel.label')} data-order-notes-panel={compact ? 'compact' : 'tall'}
      className={cn('flex shrink-0 rounded-2xl border border-border bg-surface', compact ? 'flex-row items-start gap-1.5 p-1' : 'flex-col gap-1.5 p-2')}>
      {field('notes')}
      {field('invoiceNote')}
      {compact ? (
        <>
          <button type="button" onClick={() => setPhotosOpen(true)} aria-haspopup="dialog" aria-label={t('orders.notes_panel.camera', { count: images.value.length })}
            title={t('orders.notes_panel.attach')} data-touch-ok=""
            className="relative grid size-[38px] shrink-0 place-items-center rounded-xl border-[1.5px] border-dashed border-border text-brand hover:border-brand after:absolute after:-inset-1 after:content-['']">
            <Camera size={18} aria-hidden="true" />
            <span data-photo-count="" aria-hidden="true" className="absolute -top-1.5 -start-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-brand px-1 text-sm leading-none font-bold text-white">{images.value.length}</span>
          </button>
          <OrderImagesWindow open={photosOpen} onClose={() => setPhotosOpen(false)} {...images} />
        </>
      ) : (
        <OrderImagesField strip {...images} />
      )}
    </section>
  );
}
