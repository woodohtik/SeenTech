import React from 'react';

/**
 * seen-order-invoice-note-task.md, phase 4: the order's note for the customer («الاستلام بعد العيد»), on every
 * print of its invoice. The label is the invoice's own two languages, as its other labels are. Nothing when
 * there is no note, so an invoice without one is as it was.
 *   roll: the 80mm invoice and its receipt, after the payment and before the QR, in the invoice's own type.
 *   a4:   the business invoice, a box under the totals (its colours from the A4 invoice's own variables).
 * The operator's notes (orders.notes) never come here.
 */
export function InvoiceOrderNote({ note, variant }: { note?: string | null; variant: 'roll' | 'a4' }) {
  const text = String(note || '').trim();
  if (!text) return null;
  if (variant === 'a4') {
    return (
      <div data-testid="invoice-order-note" dir="rtl"
        style={{ border: '1px solid var(--line)', borderRadius: 6, padding: '7px 10px', fontSize: 11, color: 'var(--ink)' }}>
        <b>ملاحظات / Notes</b>
        <div data-note-text="" className="whitespace-pre-line break-words">{text}</div>
      </div>
    );
  }
  return (
    <div data-testid="invoice-order-note" className="border-b border-solid border-slate-300 pb-1 mb-1 text-[9px] text-slate-800">
      <p className="font-bold">ملاحظة / Note:</p>
      <p data-note-text="" className="font-bold whitespace-pre-line break-words">{text}</p>
    </div>
  );
}
