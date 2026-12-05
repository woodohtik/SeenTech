import { describe, expect, it } from 'vitest';
import { visibleReportTabs } from './visibleReportTabs';

// seen-reports-by-role-study.md, ف4: reports.inventory alone (the warehouse
// keeper) opens the stock and suppliers tabs, nothing else.
const all = { view: true, inventory: true, financial: true, tax: true, ordersOn: true };

describe('visibleReportTabs', () => {
  it('the owner: every tab, in the page order', () => {
    expect(visibleReportTabs(all)).toEqual(['general', 'financial', 'profit_loss', 'orders', 'inventory', 'staff', 'suppliers_purchases', 'vat', 'zreports', 'tailor_commissions']);
  });
  it('the warehouse keeper: stock and suppliers only', () => {
    expect(visibleReportTabs({ view: false, inventory: true, financial: false, tax: false, ordersOn: true })).toEqual(['inventory', 'suppliers_purchases']);
  });
  it('neither permission: nothing', () => {
    expect(visibleReportTabs({ view: false, inventory: false, financial: true, tax: true, ordersOn: true })).toEqual([]);
  });
  it('a branch manager (no tax), a fabric store (no orders)', () => {
    expect(visibleReportTabs({ ...all, tax: false, ordersOn: false })).toEqual(['general', 'financial', 'profit_loss', 'inventory', 'staff', 'suppliers_purchases', 'zreports']);
  });
});
