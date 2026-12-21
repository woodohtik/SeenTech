/** What was paid, and how (one row of the order's `payments`). */
type PaidLine = { method?: string | null; amount?: number | string | null };

/**
 * An order after a payment, with the server's own numbers (record_order_payment).
 * The list, the unpaid list and the open details panel all take it (round 4 M6:
 * the panel kept the old numbers until it was closed and opened again).
 * `parts`: what this payment was made with, added to the order's payments when they were read, so the list's chip
 * says every way at once (seen-split-payment-task.md, phase 2).
 */
export function applyPayment<T extends { id: string; paidAmount: number; remainingAmount: number; payments?: PaidLine[] }>(
  order: T | null, orderId: string, paid: number, remaining: number, parts?: PaidLine[],
): T | null {
  if (!order || order.id !== orderId) return order;
  const payments = parts && Array.isArray(order.payments) ? { payments: [...order.payments, ...parts] } : {};
  return { ...order, paidAmount: paid, remainingAmount: remaining, ...payments };
}

/**
 * The same for the payment window, which can finish the order in the same call
 * («تم التسليم» with the rest paid): when the server says the order completed,
 * its stage moves with the money. The window kept «المتبقي 150، أخذ المقاسات»
 * after the order was paid and handed over (trial on staging, 2026-12-08).
 */
export function applyPaymentResult<T extends { id: string; paidAmount: number; remainingAmount: number; status: unknown; payments?: PaidLine[] }>(
  order: T | null, orderId: string,
  result: { paid_amount: number | string; remaining_amount: number | string; completed?: boolean },
  stage: string | null,
  parts?: PaidLine[],
): T | null {
  const paid = applyPayment(order, orderId, Number(result.paid_amount), Number(result.remaining_amount), parts);
  if (!paid || paid === order || !result.completed || !stage) return paid;
  return { ...paid, status: stage as T['status'] };
}
