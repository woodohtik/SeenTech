import React from 'react';
import { useTranslation } from 'react-i18next';
import { Clock } from 'lucide-react';
import { cn } from '../../lib/utils';

/**
 * Why an order shows its receipt and not a tax invoice (seen-order-invoice-partial-payment-task.md, phase 3):
 * - its deposit was left out for want of an open shift: say so, with «افتح الوردية وسجّل العربون»;
 * - nothing paid: the tax invoice comes with the first amount received;
 * - paid, and still no invoice (an order paid in part before the invoice came with the first payment):
 *   it comes with the next payment or the delivery.
 * In place of the small «تصدر الفاتورة عند السداد».
 */
export function invoiceWaitKey(paid: number, skipped?: boolean): string {
  if (skipped) return 'orders.invoice_wait.deposit_skipped';
  return paid > 0.005 ? 'orders.invoice_wait.paid_no_invoice' : 'orders.invoice_wait.unpaid';
}

export default function InvoiceWaitNote({ paid, skipped, onRecord, busy, className }: {
  paid: number;
  /** The deposit was left out (no open shift). */
  skipped?: boolean;
  /** Opens the shift and records the same amount on the same order. */
  onRecord?: () => void;
  busy?: boolean;
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <div role={skipped ? 'alert' : 'status'} data-invoice-wait={skipped ? 'deposit_skipped' : paid > 0.005 ? 'paid' : 'unpaid'}
      className={cn('flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-sm font-bold',
        skipped ? 'border-warning/30 bg-[var(--seen-warning-bg)] text-warning' : 'border-border bg-surface-muted/60 text-content', className)}>
      <span className="flex items-center gap-1.5"><Clock size={16} aria-hidden="true" className="shrink-0" />{t(invoiceWaitKey(paid, skipped))}</span>
      {skipped && onRecord && (
        <button type="button" onClick={onRecord} disabled={busy}
          className="min-h-11 rounded-lg bg-brand px-3 text-sm font-black text-white hover:bg-brand/90 disabled:opacity-60">
          {busy ? t('common.loading') : t('orders.invoice_wait.open_shift_record')}
        </button>
      )}
    </div>
  );
}
