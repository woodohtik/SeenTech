import { describe, expect, it } from 'vitest';
import matrix from '../shared/permissionsMatrix.json';
import { mobileTabsFor } from './navigation';

/**
 * seen-mobile-first-task.md, ق1: the phone's bottom bar, role by role -- at most three sections from
 * the role's own order (those it has the permission and the module for), «المزيد» holding the rest.
 * The permissions decide, as in the sidebar: no table of its own.
 */
const roles = matrix.roles as Record<string, string[]>;
const ALL_MODULES = ['pos', 'orders', 'inventory', 'invoicing', 'customers'];
const asRole = (role: string, modules = ALL_MODULES, vertical: string | null = 'mens_tailoring') =>
  mobileTabsFor(role, (p) => roles[role].includes(p), modules, vertical);
const ids = (items: { id: string }[]) => items.map((i) => i.id);

describe('mobileTabsFor: the bottom bar by role', () => {
  it('the owner, admin and manager: home, orders, customers; the rest in «المزيد»', () => {
    for (const role of ['owner', 'admin', 'manager']) {
      const nav = asRole(role);
      expect(ids(nav.tabs)).toEqual(['dashboard', 'orders', 'customers']);
      expect(ids(nav.more)).toEqual(['sales', 'inventory', 'suppliers', 'reports', 'settings']);
    }
  });

  it('the branch manager: the same three, and no settings', () => {
    const nav = asRole('branch_manager');
    expect(ids(nav.tabs)).toEqual(['dashboard', 'orders', 'customers']);
    expect(ids(nav.more)).toEqual(['sales', 'inventory', 'suppliers', 'reports']);
  });

  it('the cashier: orders, the cash box, customers; stock in «المزيد»', () => {
    const nav = asRole('cashier');
    expect(ids(nav.tabs)).toEqual(['orders', 'sales', 'customers']);
    expect(ids(nav.more)).toEqual(['inventory']);
  });

  it('the tailor: «شغلي» and orders, nothing else', () => {
    const nav = asRole('tailor');
    expect(ids(nav.tabs)).toEqual(['my_work', 'orders']);
    expect(nav.tabs[0].to).toBe('/my-work');
    expect(ids(nav.more)).toEqual([]);
  });

  it('the warehouse keeper: stock, suppliers, reports; home and orders in «المزيد»', () => {
    const nav = asRole('warehouse_manager');
    expect(ids(nav.tabs)).toEqual(['inventory', 'suppliers', 'reports']);
    expect(ids(nav.more)).toEqual(['dashboard', 'orders']);
  });

  it('the accountant: the general rule, the first three in the sidebar\'s order', () => {
    const nav = asRole('accountant');
    expect(ids(nav.tabs)).toEqual(['dashboard', 'orders', 'sales']);
    expect(ids(nav.more)).toEqual(['suppliers', 'reports']);
  });

  it('never more than three sections, and none twice', () => {
    for (const role of Object.keys(roles)) {
      const nav = asRole(role);
      expect(nav.tabs.length).toBeLessThanOrEqual(3);
      const all = [...ids(nav.tabs), ...ids(nav.more)];
      expect(new Set(all).size).toBe(all.length);
    }
  });
});

describe('mobileTabsFor: the shop and the person decide, not the role\'s name', () => {
  it('a cashier without the customers permission: the next section takes its place', () => {
    const nav = mobileTabsFor('cashier', (p) => roles.cashier.includes(p) && p !== 'customers.view', ALL_MODULES, 'mens_tailoring');
    expect(ids(nav.tabs)).toEqual(['orders', 'sales', 'inventory']);
    expect(ids(nav.more)).toEqual([]);
  });

  it('a shop without the customers module: the owner\'s third tab is the cash box', () => {
    const nav = asRole('owner', ['pos', 'orders', 'inventory', 'invoicing']);
    expect(ids(nav.tabs)).toEqual(['dashboard', 'orders', 'sales']);
    expect(ids(nav.more)).toEqual(['inventory', 'suppliers', 'reports', 'settings']);
  });

  it('quotes only for the activities that have them (furniture): in «المزيد»', () => {
    expect(ids(asRole('owner', ALL_MODULES, 'furniture').more)).toEqual(['sales', 'quotes', 'inventory', 'suppliers', 'reports', 'settings']);
    expect(ids(asRole('owner').more)).not.toContain('quotes');
  });

  it('a custom role (no known name): the general rule from its permissions', () => {
    const can = (p: string) => ['orders.view', 'inventory.view', 'reports.view'].includes(p);
    const nav = mobileTabsFor('custom_role', can, ALL_MODULES, 'mens_tailoring');
    expect(ids(nav.tabs)).toEqual(['orders', 'inventory', 'reports']);
    expect(ids(nav.more)).toEqual([]);
  });

  it('before the shop\'s modules are known nothing is hidden for them', () => {
    expect(ids(asRole('owner', []).tabs)).toEqual(['dashboard', 'orders', 'customers']);
  });
});
