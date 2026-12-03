/**
 * The order list's red badge (seen-merchant-trial-test-2026-11-26.md, phase 3
 * item 9): what is left on THIS order. The customer's whole debt is shown when
 * the badge is opened, and in their profile -- not on each order's card.
 *
 * A cancelled order owes nothing (seen-live-audit-round5-2026-12-03-task.md,
 * M1): its remaining_amount is total less paid (a generated column) and stays
 * as it was, but its deposit went back and nothing more is due.
 */
type Due = { id?: string; remainingAmount?: number | null; status?: string | null };

export function orderBadgeDue(order: Due): number {
  if (order.status === 'cancelled') return 0;
  return Math.max(0, Number(order.remainingAmount) || 0);
}

export function customerTotalDue(unpaid: ReadonlyArray<Due>): number {
  return unpaid.reduce((sum, o) => sum + orderBadgeDue(o), 0);
}
