/**
 * What an empty orders list says (seen-full-live-test-2026-12-13-task.md, ت8): by the tab, the filters, and whether
 * the shop has any order at all. Translation keys; `action` is the button's, absent where none fits.
 */
export type OrdersEmpty = { title: string; desc: string; action?: string };

export function ordersEmpty(tab: 'active' | 'completed' | string, filtered: boolean, hasOrders: boolean): OrdersEmpty {
  if (filtered) return { title: 'orders.empty.no_match_title', desc: 'orders.empty.no_match_desc' };
  if (!hasOrders) return { title: 'orders.no_orders_currently', desc: 'orders.empty.none_desc', action: 'orders.create_first_order' };
  if (tab === 'completed') return { title: 'orders.empty.completed_title', desc: 'orders.empty.completed_desc' };
  return { title: 'orders.empty.active_title', desc: 'orders.empty.active_desc', action: 'orders.empty.new_order' };
}
