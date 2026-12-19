import { supabase } from '../lib/supabase/client';
import type { InvoiceBuyerExtras } from '../components/printing/standardInvoiceParties';
import { shopForInvoice } from './invoiceShop';
import { Tenant, TaxInvoice } from '../types';
import { decodeInvoiceExtendedNotes } from '../utils/b2bHelper';
import { decodeOrderRow } from '../utils/orderHistoryHelper';
import { attachOfferShares, offersFromSnapshot } from '../lib/offers/invoiceOffers';

/**
 * Keeps the order's original tax invoice (tax_invoices.paid_amount) in
 * sync whenever a payment changes orders.paid_amount. These are two
 * independent columns with no DB trigger between them -- without this,
 * paying off an order's balance (Orders.tsx's quick payment, or POS's
 * debt settlement) would leave the tax-invoice registry and any re-shown
 * invoice still displaying the old, stale paid/remaining amounts. A
 * missing tax_invoices row (order never had one) is a silent no-op.
 *
 * Goes through the sync_tax_invoice_paid_amount RPC (SECURITY DEFINER),
 * not a plain client UPDATE: tax_invoices has no direct client write
 * policy at all (seen-cto-sprint0-critical-fixes-task.md item 5 --
 * issued tax invoices are immutable except through this kind of
 * narrowly-scoped RPC or service-role/ZATCA server code). A plain
 * .update() here was live-tested and already silently blocked by
 * prevent_tax_invoice_tamper for any real (non-test) order anyway.
 */
export async function syncTaxInvoicePaidAmount(orderId: string, paidAmount: number): Promise<void> {
  await supabase.rpc('sync_tax_invoice_paid_amount', { p_order_id: orderId, p_paid_amount: paidAmount });
}

/**
 * Fetches the real, original tax invoice for a single order -- same
 * mapping TaxInvoices.tsx uses for its registry, scoped to one order_id
 * instead of the whole tenant. Lets any screen that already has an order
 * (Orders, POS's debt-settlement receipt) show/print the exact same
 * invoice as the tax-invoice registry, instead of fabricating a new one.
 *
 * Bug report (2026-11-16): only create_pos_sale (an actual POS checkout)
 * ever created a tax_invoices row -- an order created directly in
 * "الطلبات" never got one, so settling its debt later, or just viewing
 * its invoice, fell through to a plain payment-confirmation fallback
 * ("لا توجد فاتورة ضريبية أصلية") in both POS.tsx and Orders.tsx.
 *
 * status-review-2026-11-17/seen-status-fix-regressions-task.md item 7:
 * this used to call issue_tax_invoice_for_order on every call -- a read
 * action ("عرض الفاتورة") silently issued a real, ZATCA-hash-chained tax
 * invoice as a side effect, for any order, by any staff member. Pure read
 * now: it only looks up an invoice that already exists. A missing
 * invoice falls through to each screen's own existing no-invoice
 * fallback, unchanged. See issueTaxInvoiceForOrder below for the
 * explicit, role-gated action that actually creates one.
 *
 * Returns null if the order has no tax invoice yet, or doesn't exist/
 * belong to this tenant.
 */
export async function fetchTaxInvoiceForOrder(
  tenantId: string,
  orderId: string,
  /** A refused read throws; without it, it reads as «no invoice» (as every caller before expects). */
  strict = false
): Promise<{ invoice: TaxInvoice; tenant: Tenant } | null> {
  const [{ data: tenantData, error: shopError }, { data: invoiceRow, error: invoiceError }, { data: orderRow }] = await Promise.all([
    supabase.from('tenants').select('*').eq('id', tenantId).maybeSingle(),
    supabase.from('tax_invoices').select('*').eq('tenant_id', tenantId).eq('order_id', orderId).maybeSingle(),
    supabase.from('orders').select('branch_id, tracking_token, notes, applied_offers').eq('id', orderId).maybeSingle(),
  ]);

  if (strict && (shopError || invoiceError)) throw shopError || invoiceError;
  if (!invoiceRow) return null;

  // Everything else the print needs, read together (seen-full-live-test-2026-12-13-task.md, س1: «تم حفظ الطلب»
  // waited on five reads one after another): the branch, the maker, the lines' specs, the offers' lines, the buyer.
  const extNotes = decodeInvoiceExtendedNotes(invoiceRow.notes);
  const offers = offersFromSnapshot(orderRow?.applied_offers);
  const isB2BInvoice = extNotes.is_b2b !== undefined ? extNotes.is_b2b : (invoiceRow.is_b2b || invoiceRow.invoice_type === 'standard_b2b' || !!invoiceRow.vat_number);
  const none = Promise.resolve({ data: null as any });
  const [{ data: branch }, { data: staffRow }, { data: lineRows }, { data: offerLines }, { data: buyerRow }] = await Promise.all([
    orderRow?.branch_id ? supabase.from('branches').select('name').eq('id', orderRow.branch_id).maybeSingle() : none,
    invoiceRow.created_by ? supabase.from('staff').select('name').eq('id', invoiceRow.created_by).maybeSingle() : none,
    // The order lines' specs (the vertical's own fields), for the prints (seen-verticals-readiness-task.md Phase 3).
    supabase.from('order_items').select('attributes').eq('tenant_id', tenantId).eq('order_id', orderId).eq('type', 'custom').order('created_at'),
    // seen-promotional-offers-task.md: each line's offer share, from the order's own lines.
    offers.length ? supabase.from('order_items').select('name, garment_type, quantity, price, offer_discount').eq('tenant_id', tenantId).eq('order_id', orderId) : none,
    // seen-b2b-tax-invoice-official-task.md: the business buyer's CR and national address as kept
    // with the invoice; an invoice from before then reads the customer's as they are now.
    isB2BInvoice && !extNotes.b2b_address && invoiceRow.customer_id
      ? supabase.from('customers').select('cr_number, national_address').eq('tenant_id', tenantId).eq('id', invoiceRow.customer_id).maybeSingle() : none,
  ]);
  const branchName: string | undefined = branch?.name;
  const creatorName: string | undefined = staffRow?.name;

  // The shop as its invoices print it (services/invoiceShop.ts, moved from here as it was).
  const tenant = shopForInvoice(tenantData);

  const paidAmount = invoiceRow.paid_amount !== undefined && invoiceRow.paid_amount !== null
    ? Number(invoiceRow.paid_amount)
    : Number(invoiceRow.total_amount);

  // Bug report (2026-11-17): "عند استعراض فاتوره طلب تفصيل ما يظهر الطلب في
  // الفاتوره" -- a تفصيل (custom tailoring) order created directly in
  // "الطلبات" never has a POS-style items array to read: it was never put
  // through create_pos_sale (no order_items row, no tax_invoices.notes
  // items), its items live only on the order's OWN row, encoded into
  // orders.notes by encodeOrderRow (Orders.tsx's own create/edit flow) --
  // the exact thing decodeOrderRow already exists to read back out. Falls
  // back to that when the invoice itself carries no items, normalizing to
  // the {type, garmentType, quantity, price} shape TaxInvoiceDocument reads
  // (these orders have no `type` field of their own -- they are always the
  // tailoring form's own items, so 'custom' is correct here, not a guess).
  const invoiceItems = extNotes.items || invoiceRow.items;
  const baseItems = Array.isArray(invoiceItems) && invoiceItems.length > 0
    ? invoiceItems
    : (decodeOrderRow(orderRow)?.items || []).map((item: any) => ({ type: item.type || 'custom', ...item }));
  const orderOwnItems = attachOfferShares(attachLineAttributes(baseItems, lineRows || []), offerLines || []);

  const invoice = {
    id: invoiceRow.id,
    invoiceNumber: invoiceRow.invoice_number,
    orderId: invoiceRow.order_id,
    tenantId: invoiceRow.tenant_id,
    customerId: invoiceRow.customer_id,
    customerName: invoiceRow.customer_name,
    items: orderOwnItems,
    subTotal: invoiceRow.subtotal,
    taxRate: invoiceRow.tax_rate,
    taxAmount: invoiceRow.tax_amount,
    totalAmount: invoiceRow.total_amount,
    isB2B: isB2BInvoice,
    b2bCompanyName: extNotes.b2b_company_name || invoiceRow.customer_name,
    b2bTRN: invoiceRow.vat_number,
    b2bCr: extNotes.b2b_cr || buyerRow?.cr_number || undefined,
    b2bAddress: extNotes.b2b_address || buyerRow?.national_address || undefined,
    qrCodeBase64: invoiceRow.zatca_qr || invoiceRow.qr_payload, // P2.5: the Phase 2 QR once signed (ZATCA's own for a cleared invoice)
    issuedAt: invoiceRow.issued_at,
    createdBy: extNotes.created_by || creatorName || invoiceRow.created_by || '',
    status: invoiceRow.status === 'issued' ? 'valid' : 'cancelled',
    paidAmount,
    remainingAmount: Math.max(0, Number(invoiceRow.total_amount) - paidAmount),
    branchName,
    trackingToken: orderRow?.tracking_token || undefined,
    offers,
    // The invoice's own copy of the order's note: a later change to the order never reaches a printed invoice.
    invoiceNote: extNotes.invoice_note || undefined,
  } as TaxInvoice & InvoiceBuyerExtras;

  return { invoice, tenant };
}

/**
 * Explicitly issues a tax invoice for an order that doesn't have one yet
 * -- the action fetchTaxInvoiceForOrder used to trigger as a side effect
 * of a plain view (seen-status-fix-regressions-task.md item 7). Call this
 * only from an explicit, role-gated "إصدار فاتورة ضريبية" action; the RPC
 * itself also enforces the same role (owner/admin/manager/accountant) and
 * requires the order to be fully paid or delivered, so this is UX, not
 * the real security boundary.
 */
export async function issueTaxInvoiceForOrder(orderId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const { error } = await supabase.rpc('issue_tax_invoice_for_order', {
    p_operation_id: globalThis.crypto.randomUUID(),
    p_order_id: orderId,
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

/**
 * Gives each custom (tailoring) line of an invoice the attributes of the
 * matching order_items row, in order -- only when the counts match, so a
 * line is never given another line's specs. A line that already carries
 * attributes keeps them.
 */
export function attachLineAttributes<T extends Record<string, any>>(
  items: T[],
  rows: Array<{ attributes?: Record<string, unknown> | null }>,
): T[] {
  const customIdx = items.map((it, i) => ((it?.type || 'custom') === 'custom' ? i : -1)).filter((i) => i >= 0);
  if (customIdx.length === 0 || customIdx.length !== rows.length) return items;
  const out = items.slice();
  customIdx.forEach((itemIndex, n) => {
    const item = out[itemIndex];
    if (item && !item.attributes && rows[n]?.attributes) out[itemIndex] = { ...item, attributes: rows[n].attributes };
  });
  return out;
}

