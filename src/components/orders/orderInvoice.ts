import type { Order, TaxInvoice, Tenant } from '../../types';
import { fetchShopForInvoice } from '../../services/invoiceShop';
import { fetchTaxInvoiceForOrder } from '../../services/taxInvoiceService';
import { untaxedInvoiceView } from '../printing/untaxedInvoiceData';

/** What the invoice's window shows. `untaxed`: the «فاتورة» of a shop with no tax, from the order itself. */
export type OrderInvoiceView = { invoice: TaxInvoice; tenant: Tenant; untaxed?: boolean };

/**
 * An order's invoice as «الفاتورة» gives it: the shop's own when it has no tax, else the tax invoice; null when there
 * is none yet (its receipt is shown then). `shop` is read when the screen has not got it.
 * `strict`: a read that fails throws, and is never taken for «no invoice yet» (seen-invoice-after-delivery-payment-task.md).
 */
export async function readOrderInvoice(order: Order, tenantId: string, shop: Tenant | null, strict = false): Promise<OrderInvoiceView | null> {
  return untaxedInvoiceView(order, shop ?? await fetchShopForInvoice(tenantId)) ?? await fetchTaxInvoiceForOrder(tenantId, order.id, strict);
}
