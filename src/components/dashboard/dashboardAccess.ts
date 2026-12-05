/**
 * Which home page cards a member of staff sees (seen-reports-by-role-study.md,
 * ف2): each by its own permission. «dashboard.view» opens the page, not the
 * cards (it used to open the orders, stock and customers cards to everyone).
 */
import type { PermissionKey } from '../../shared/permissionKeys';

export interface DashboardAccess {
  revenue: boolean;
  orders: boolean;
  inventory: boolean;
  customers: boolean;
  /** The balances past due (ف9): every activity, with the revenue. */
  debts: boolean;
}

export function dashboardAccess(has: (permission: PermissionKey) => boolean, ordersModuleOn: boolean): DashboardAccess {
  return {
    revenue: has('dashboard.revenue'),
    // A shop that takes no orders (a fabric store) shows no order cards.
    orders: has('dashboard.orders') && ordersModuleOn,
    inventory: has('dashboard.inventory'),
    customers: has('dashboard.customers'),
    debts: has('dashboard.revenue'),
  };
}
