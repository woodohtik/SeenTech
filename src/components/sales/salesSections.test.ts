import { describe, expect, it } from 'vitest';
import matrix from '../../shared/permissionsMatrix.json';
import { SALES_PERMISSIONS, isPosOn, salesLabelKey, salesSubTabs, salesTitleKey, salesTopTabs } from './salesSections';

// seen-remove-pos-mens-tailoring-task.md, phase 1.
const roles = matrix.roles as Record<string, string[]>;
const can = (role: string) => (p: string) => roles[role].includes(p);
const all = () => true;

describe('the selling screen is one module of the shop', () => {
  it('is on when the shop has the module, and while its modules are not known yet', () => {
    expect(isPosOn(['pos', 'orders'])).toBe(true);
    expect(isPosOn([])).toBe(true); // nothing disappears while loading
    expect(isPosOn(['orders', 'inventory', 'invoicing', 'customers'])).toBe(false);
  });
});

describe('a shop with the selling screen: the section as it is today', () => {
  it('the owner and the cashier see the three tabs of today, in today\'s order', () => {
    expect(salesTopTabs(true, all)).toEqual(['pos', 'returns', 'shifts']);
    expect(salesTopTabs(true, can('cashier'))).toEqual(['pos', 'returns', 'shifts']);
  });

  it('the invoices and the credit notes stay under the selling tab', () => {
    expect(salesSubTabs('pos')).toEqual(['pos_main', 'sales_record', 'credit_notes']);
    expect(salesSubTabs('returns')).toEqual(['returns_main', 'returns_record']);
    expect(salesSubTabs('shifts')).toEqual(['shifts_main', 'shifts_record']);
  });

  it('is named «المبيعات»', () => {
    expect(salesLabelKey(true)).toBe('common.sales');
    expect(salesTitleKey(true)).toBe('sales.title');
  });
});

describe('a shop without the selling screen: «الصندوق والفواتير»', () => {
  it('has no selling tab, opens on the shift, and the invoices are a tab of their own', () => {
    const tabs = salesTopTabs(false, all);
    expect(tabs).not.toContain('pos');
    expect(tabs[0]).toBe('shifts');
    expect(tabs).toEqual(['shifts', 'invoices', 'returns']);
    expect(salesSubTabs('invoices')).toEqual(['sales_record', 'credit_notes']);
  });

  it('is named «الصندوق والفواتير»', () => {
    expect(salesLabelKey(false)).toBe('common.cash_and_invoices');
    expect(salesTitleKey(false)).toBe('sales.title_cash_invoices');
  });
});

describe('each tab by its own permission', () => {
  it('the section opens with any of the three permissions', () => {
    expect([...SALES_PERMISSIONS].sort()).toEqual(['invoices.view', 'sales.view', 'shifts.manage']);
  });

  it('the accountant sees the invoices only -- with the selling screen or without it', () => {
    expect(roles.accountant).toContain('invoices.view');
    expect(roles.accountant).not.toContain('sales.view');
    expect(salesTopTabs(false, can('accountant'))).toEqual(['invoices']);
    expect(salesTopTabs(true, can('accountant'))).toEqual(['invoices']);
  });

  it('the shift needs shifts.manage, the returns what they need today (sales.view)', () => {
    const only = (...perms: string[]) => (p: string) => perms.includes(p);
    expect(salesTopTabs(false, only('shifts.manage'))).toEqual(['shifts']);
    expect(salesTopTabs(false, only('sales.view'))).toEqual(['returns']);
    expect(salesTopTabs(true, only('sales.view'))).toEqual(['pos', 'returns']);
    // The selling tab holds the invoices today; who cannot see invoices keeps it as it is.
    expect(salesTopTabs(true, only('sales.view', 'invoices.view'))).toEqual(['pos', 'returns']);
  });

  it('the tailor sees nothing of it', () => {
    expect(salesTopTabs(false, can('tailor'))).toEqual([]);
    expect(salesTopTabs(true, can('tailor'))).toEqual([]);
  });
});

describe('the route /sales', () => {
  it('opens with the section\'s three permissions, in both route tables', async () => {
    const { readFileSync } = await import('node:fs');
    const app = readFileSync('src/App.tsx', 'utf8');
    const routes = app.split('<Route path="/sales"').slice(1).map((r) => r.slice(0, r.indexOf('<Sales ')));
    expect(routes).toHaveLength(2);
    for (const route of routes) {
      const perms = /permission=\{\[([^\]]+)\]\}/.exec(route)?.[1].replace(/['\s]/g, '').split(',').sort();
      expect(perms).toEqual([...SALES_PERMISSIONS].sort());
      expect(route).toContain("'accountant'");
    }
  });
});
