/**
 * An order after a payment, with the server's own numbers (record_order_payment).
 * The list, the unpaid list and the open details panel all take it (round 4 M6:
 * the panel kept the old numbers until it was closed and opened again).
 */
export function applyPayment<T extends { id: string; paidAmount: number; remainingAmount: number }>(
  order: T | null, orderId: string, paid: number, remaining: number,
): T | null {
  if (!order || order.id !== orderId) return order;
  return { ...order, paidAmount: paid, remainingAmount: remaining };
}

/**
 * The same for the payment window, which can finish the order in the same call
 * («تم التسليم» with the rest paid): when the server says the order completed,
 * its stage moves with the money. The window kept «المتبقي 150، أخذ المقاسات»
 * after the order was paid and handed over (trial on staging, 2026-12-08).
 */
export function applyPaymentResult<T extends { id: string; paidAmount: number; remainingAmount: number; status: unknown }>(
  order: T | null, orderId: string,
  result: { paid_amount: number | string; remaining_amount: number | string; completed?: boolean },
  stage: string | null,
): T | null {
  const paid = applyPayment(order, orderId, Number(result.paid_amount), Number(result.remaining_amount));
  if (!paid || paid === order || !result.completed || !stage) return paid;
  return { ...paid, status: stage as T['status'] };
}
