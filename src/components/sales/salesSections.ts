/**
 * seen-remove-pos-mens-tailoring-task.md, phase 1: what the section «المبيعات» holds.
 *
 * The selling screen is one module of the shop (tenants.enabled_modules, `pos`).
 * A shop that has it sees the section as it always was. A shop without it sees
 * «الصندوق والفواتير»: the shift first, the invoices and the credit notes in a
 * tab of their own, and the returns -- everything an order's money needs, with
 * no selling screen. Each tab opens by its own permission, so the accountant
 * (invoices.view) comes in and sees the invoices only.
 */
export type SalesTopTab = 'pos' | 'invoices' | 'returns' | 'shifts';
export type SalesSubTab = 'pos_main' | 'sales_record' | 'credit_notes' | 'returns_main' | 'returns_record' | 'shifts_main' | 'shifts_record';

/** Any one of these opens the section (the route and the menu). */
export const SALES_PERMISSIONS = ['sales.view', 'invoices.view', 'shifts.manage'] as const;
export type SalesPermission = (typeof SALES_PERMISSIONS)[number];

/** The shop sells from the selling screen. While its modules are not known yet: yes, nothing disappears while loading. */
export function isPosOn(modules: readonly string[]): boolean {
  return modules.length === 0 || modules.includes('pos');
}

/** The section's tabs for this person, the first one being where it opens. */
export function salesTopTabs(posOn: boolean, can: (permission: SalesPermission) => boolean): SalesTopTab[] {
  const selling = posOn && can('sales.view');
  const tabs: SalesTopTab[] = [];
  if (selling) tabs.push('pos');
  if (!posOn && can('shifts.manage')) tabs.push('shifts');
  // Under the selling tab the invoices are where they always were; without it they are a tab.
  if (!selling && can('invoices.view')) tabs.push('invoices');
  if (can('sales.view')) tabs.push('returns');
  if (posOn && can('shifts.manage')) tabs.push('shifts');
  return tabs;
}

const SUB_TABS: Record<SalesTopTab, SalesSubTab[]> = {
  pos: ['pos_main', 'sales_record', 'credit_notes'],
  invoices: ['sales_record', 'credit_notes'],
  returns: ['returns_main', 'returns_record'],
  shifts: ['shifts_main', 'shifts_record'],
};

export function salesSubTabs(tab: SalesTopTab): SalesSubTab[] {
  return SUB_TABS[tab];
}

/** The section's name in the menu. */
export function salesLabelKey(posOn: boolean): 'common.sales' | 'common.cash_and_invoices' {
  return posOn ? 'common.sales' : 'common.cash_and_invoices';
}

/** The page's heading. */
export function salesTitleKey(posOn: boolean): 'sales.title' | 'sales.title_cash_invoices' {
  return posOn ? 'sales.title' : 'sales.title_cash_invoices';
}
