import type { TFunction } from 'i18next';
import { taxRateFraction } from '../shared/taxRate';

/**
 * The sales log's number and type cells (seen-live-audit-round4-2026-12-03-task.md, M9).
 * - The number is the legal invoice number (INV-22) when the sale has one;
 *   otherwise it is the order's own reference, labelled as an order.
 * - The type of an order with no invoice is «طلب», not «فاتورة».
 */
type Row = { id: string; orderNumber?: number | string; invoiceNumber?: string; isB2B?: boolean };

export function SaleNumber({ order, t }: { order: Row; t: TFunction }) {
  if (order.invoiceNumber) return <>{order.invoiceNumber}</>;
  return (
    <span className="inline-flex items-baseline gap-1">
      <span className="text-sm font-bold text-content-muted">{t('sales_record.order_ref')}</span>
      <span>#{order.orderNumber || order.id.slice(-6).toUpperCase()}</span>
    </span>
  );
}

export function SaleTypeLabel({ order, t }: { order: Row; t: TFunction }) {
  if (order.isB2B) return <>{t('tax_invoices.b2b_label')}</>;
  if (!order.invoiceNumber) return <>{t('sales_record.type_order')}</>;
  return <><span data-vat-only>{t('tax_invoices.b2c_label')}</span><span data-vat-off-only>{t('tax_invoices.plain_label')}</span></>;
}

/** A sale taken back in full or in part (its sales_returns), or null. */
export function returnState(total: number, refunded: number | undefined): 'returned' | 'partly_returned' | null {
  const back = Number(refunded) || 0;
  if (back <= 0) return null;
  return back >= (Number(total) || 0) - 0.005 ? 'returned' : 'partly_returned';
}

/** The sales log's status badge (moved from SalesRecord.tsx); a sale taken back says so (M9). */
export function saleStatusBadge(order: { status?: string; totalAmount?: number; refundedAmount?: number }, t: TFunction) {
  const back = returnState(Number(order.totalAmount) || 0, order.refundedAmount);
  if (back === 'returned') return { label: t('sales_record.status_returned'), className: 'bg-[var(--seen-danger-bg)] text-danger' };
  if (back === 'partly_returned') return { label: t('sales_record.status_partly_returned'), className: 'bg-warning/10 text-warning' };
  if (order.status === 'delivered') return { label: t('pos.delivered'), className: 'bg-[var(--seen-success-bg)] text-success' };
  // A returned order is set to 'cancelled' -- falling through to the
  // generic "pending" bucket below made every returned invoice in the
  // Returns Record list misleadingly show as still awaiting processing.
  if (order.status === 'cancelled') return { label: t('common.status_cancelled'), className: 'bg-[var(--seen-danger-bg)] text-danger' };
  return { label: t('pos.pending'), className: 'bg-brand/10 text-brand' };
}

/**
 * The VAT rate a reprint uses (a fraction). The stored rate when there is one
 * (0 included -- «||» used to lose it); none on a shop not registered for VAT;
 * 15% for an old row of a registered shop that stored no rate (P1.2). Round 4, found checking M1 on staging.
 */
export function saleVatRate(order: { taxRate?: unknown; taxAmount?: unknown }, shopTaxEnabled: boolean): number {
  const stored = taxRateFraction(order.taxRate as any);
  if (stored !== null && stored !== undefined) return stored;
  return shopTaxEnabled ? 0.15 : 0;
}
