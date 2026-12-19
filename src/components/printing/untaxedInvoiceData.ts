import type { TaxInvoice, Tenant } from '../../types';

/**
 * seen-order-sheet-untaxed-invoice-task.md, phase 4 (ق1): a shop not registered for VAT has no tax_invoices
 * row to show, so its «فاتورة» is read from the order itself, in the shape TaxInvoiceDocument already reads
 * (the same print, PDF and WhatsApp). No tax, no VAT number, no QR; its number is the order's number.
 */
export interface UntaxedOrderInput {
  id: string;
  orderNumber?: number | string | null;
  tenantId: string;
  customerName: string;
  items: any[];
  totalAmount: number;
  paidAmount: number;
  discountAmount?: number | null;
  paymentMethod?: string | null;
  createdAt?: string | null;
  trackingToken?: string | null;
  /** The customer's note on the invoice (seen-order-invoice-note-task.md): no tax invoice keeps a copy here. */
  invoiceNote?: string | null;
}

export function untaxedInvoiceFromOrder(order: UntaxedOrderInput): TaxInvoice {
  const total = Number(order.totalAmount) || 0;
  const paid = Number(order.paidAmount) || 0;
  const items = (order.items || []).map((item: any) => {
    const garmentType = item.garmentType ?? item.garment_type;
    // A tailored line saved without a type of its own reads as tailored (as fetchTaxInvoiceForOrder reads it).
    return { ...item, garmentType, type: item.type || (garmentType || !item.name ? 'custom' : 'ready_made') };
  });
  return {
    id: order.id,
    invoiceNumber: String(order.orderNumber ?? String(order.id).slice(0, 8)),
    orderId: order.id,
    tenantId: order.tenantId,
    customerName: order.customerName,
    items,
    subTotal: total,
    taxRate: 0,
    taxAmount: 0,
    totalAmount: total,
    isB2B: false,
    sellerName: '',
    sellerTRN: '',
    qrCodeBase64: '',
    issuedAt: order.createdAt || new Date().toISOString(),
    createdBy: '',
    status: 'valid',
    paidAmount: paid,
    remainingAmount: Math.max(0, total - paid),
    trackingToken: order.trackingToken || undefined,
    invoiceNote: order.invoiceNote || undefined,
    // Read by TaxInvoiceDocument as the order's own columns.
    paymentMethod: order.paymentMethod || undefined,
    discount_amount: Number(order.discountAmount) || 0,
  } as TaxInvoice;
}

/** The order as saved (its row, snake_case), read as the orders list reads it. */
export function savedOrderForInvoice(row: Record<string, any>, tenantId: string): UntaxedOrderInput {
  return {
    id: row.id,
    orderNumber: row.order_number,
    tenantId: row.tenant_id || tenantId,
    customerName: row.customer_name,
    items: row.items || [],
    totalAmount: Number(row.total_amount) || 0,
    paidAmount: Number(row.paid_amount) || 0,
    discountAmount: row.discount_amount,
    paymentMethod: row.payment_method,
    createdAt: row.created_at,
    trackingToken: row.tracking_token,
    invoiceNote: row.invoice_note,
  };
}

/** The orders list's «الفاتورة» in a shop that has turned tax off; null keeps the shop with tax on its own path. */
export function untaxedInvoiceView(order: UntaxedOrderInput, tenant: Tenant | null): { invoice: TaxInvoice; tenant: Tenant; untaxed: true } | null {
  if (!tenant || tenant.taxSettings?.enabled !== false) return null;
  return { invoice: untaxedInvoiceFromOrder(order), tenant, untaxed: true };
}
