import type { QueryClient } from '@tanstack/react-query';

/**
 * After any move of money or goods with a supplier (purchase order, payment
 * voucher, return), the supplier list, the registry table page and the
 * documents list are marked stale so they show the database's numbers
 * without a page reload (seen-live-audit-round3-2026-12-03-task.md M1).
 */
export function refreshSupplierMoney(queryClient: QueryClient, tenantId: string): void {
  queryClient.invalidateQueries({ queryKey: ['suppliers', tenantId] });
  queryClient.invalidateQueries({ queryKey: ['suppliers_page', tenantId] });
  queryClient.invalidateQueries({ queryKey: ['purchase_orders', tenantId] });
}
