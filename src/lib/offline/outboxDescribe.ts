import { offlineDb, type OutboxEntry } from './db';

/**
 * What an operation was, for the "needs review" list (team review M-9): an
 * operation the server rejected for good -- e.g. a tailoring order whose
 * deposit came out above its total after a tax change -- used to show only
 * as a count. Staff took money for it, so they need to see which one it was
 * and why it failed.
 */
export interface OutboxEntryDescription {
  id: string;
  kind: 'pos_sale' | 'tailoring_order' | 'order_create' | 'customer_measurements' | 'other';
  customerName: string | null;
  paid: number;
  createdAt: number;
  reason: string | null;
}

export async function describeOutboxEntry(entry: OutboxEntry): Promise<OutboxEntryDescription> {
  const p = (entry.payload || {}) as Record<string, any>;
  const order = (p.p_order || p.orderData || {}) as Record<string, any>;
  let customerName: string | null = order.customer_name || null;
  const customerId = order.customer_id || p.p_customer_id;
  if (!customerName && customerId) {
    try {
      customerName = (await offlineDb.cachedCustomers.get(String(customerId)))?.name || null;
    } catch {
      customerName = null;
    }
  }
  const kind = entry.type === 'pos_sale' || entry.type === 'tailoring_order' || entry.type === 'order_create' || entry.type === 'customer_measurements'
    ? entry.type
    : 'other';
  return {
    id: entry.id,
    kind,
    customerName,
    paid: Number(order.paid_amount ?? order.paidAmount ?? 0) || 0,
    createdAt: entry.createdAt,
    reason: entry.lastError || null,
  };
}
