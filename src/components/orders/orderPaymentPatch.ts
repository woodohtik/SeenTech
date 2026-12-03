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
