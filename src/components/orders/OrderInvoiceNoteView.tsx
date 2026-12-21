import React from 'react';
import { useTranslation } from 'react-i18next';

/** seen-order-invoice-note-task.md, phase 5: the order's details show the note on its invoice, when there is one. */
export function OrderInvoiceNoteView({ note }: { note?: string | null }) {
  const { t } = useTranslation();
  const text = String(note || '').trim();
  if (!text) return null;
  return (
    <section data-order-invoice-note className="rounded-xl border border-brand/20 bg-brand/5 p-3">
      <h3 className="text-sm font-bold text-content-muted">{t('orders.invoice_note.label')}</h3>
      <p className="mt-1 whitespace-pre-line break-words text-sm text-content">{text}</p>
    </section>
  );
}
