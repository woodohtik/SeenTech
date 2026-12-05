import type { ReportTab } from './reportTab';

/**
 * The reports' tabs a member of staff sees, in the page's order.
 * reports.view: the page as before (financial and tax by their own keys,
 * orders and tailors when the shop takes orders). reports.inventory alone:
 * the stock and suppliers tabs only (seen-reports-by-role-study.md, ف4).
 */
export function visibleReportTabs(o: { view: boolean; inventory: boolean; financial: boolean; tax: boolean; ordersOn: boolean }): ReportTab[] {
  if (!o.view) return o.inventory ? ['inventory', 'suppliers_purchases'] : [];
  const tabs: Array<ReportTab | false> = [
    'general',
    o.financial && 'financial',
    o.financial && 'profit_loss',
    o.ordersOn && 'orders',
    'inventory',
    'staff',
    'suppliers_purchases',
    o.tax && 'vat',
    o.financial && 'zreports',
    o.ordersOn && 'tailor_commissions',
  ];
  return tabs.filter((x): x is ReportTab => !!x);
}
