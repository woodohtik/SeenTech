import { describe, expect, it } from 'vitest';
import matrix from '../shared/permissionsMatrix.json';
import { NAVIGATION_CONFIG, isNavModuleOn, navLabelKey } from './navigation';

/**
 * seen-reports-by-role-study.md, ف5: a shop section's role list said one thing
 * and its permission another (the reports listed no branch manager, who has
 * reports.view; the home page no accountant, cashier or warehouse). The
 * permission decides (Layout), so the list follows permissionsMatrix.json.
 */
describe('the shop sections follow the permissions', () => {
  const roles = matrix.roles as Record<string, string[]>;
  for (const item of NAVIGATION_CONFIG.filter((i) => i.group === 'tenant')) {
    it(item.id, () => {
      const perms = item.permissions ?? (item.permission ? [item.permission] : []);
      const want = Object.keys(roles).filter((r) => perms.some((p) => roles[r].includes(p))).sort();
      expect(item.allowedRoles.filter((r) => r in roles).sort()).toEqual(want);
      expect(item.allowedRoles).toContain('super_admin');
      expect(item.allowedRoles).toContain('tenant_admin');
    });
  }
});

// seen-quick-start-and-no-scroll-order-task.md, phases 1 and 2.
describe('what is not a section', () => {
  it('«شغلي» is a tab inside «الطلبات», for no role a section of its own', () => {
    expect(NAVIGATION_CONFIG.some((i) => i.id === 'my_work' || i.to === '/my-work')).toBe(false);
  });
  it('«الوصول السريع» is a button above the sections, not one of them', () => {
    expect(NAVIGATION_CONFIG.some((i) => i.to === '/start')).toBe(false);
  });
});

// seen-home-order-login-polish-task.md, phase 1.
describe('the order of the sections of a shop', () => {
  const shop = NAVIGATION_CONFIG.filter((i) => i.group === 'tenant').map((i) => i.id);
  it('«الطلبات» is straight under «الرئيسية», the rest as they were', () => {
    expect(shop).toEqual(['dashboard', 'orders', 'sales', 'quotes', 'customers', 'inventory', 'suppliers', 'reports', 'settings']);
  });
  it('«برنامج الإحالة» is not a section: the gift button of «الرئيسية» opens it', () => {
    expect(NAVIGATION_CONFIG.some((i) => i.id === 'referral' || i.to === '/referral')).toBe(false);
  });
});

// seen-remove-pos-mens-tailoring-task.md, phase 1.
describe('«المبيعات» without the selling screen is «الصندوق والفواتير»', () => {
  const sales = NAVIGATION_CONFIG.find((i) => i.id === 'sales')!;
  const item = (id: string) => NAVIGATION_CONFIG.find((i) => i.id === id)!;

  it('opens with any of sales.view, invoices.view or shifts.manage -- so the accountant has it', () => {
    expect([...(sales.permissions ?? [])].sort()).toEqual(['invoices.view', 'sales.view', 'shifts.manage']);
    expect(sales.permission).toBeUndefined();
    expect(sales.allowedRoles).toContain('accountant');
    expect(sales.allowedRoles).not.toContain('tailor');
  });

  it('is not tied to the selling module any more: a shop that takes orders or issues invoices has it', () => {
    expect(isNavModuleOn(sales, ['orders', 'inventory', 'invoicing', 'customers'])).toBe(true); // men's tailoring, selling screen off
    expect(isNavModuleOn(sales, ['pos', 'inventory', 'invoicing', 'customers'])).toBe(true); // a fabric store
    expect(isNavModuleOn(sales, ['inventory', 'customers'])).toBe(false);
    expect(isNavModuleOn(sales, [])).toBe(true); // not known yet: nothing disappears while loading
  });

  it('is named by the shop\'s state', () => {
    expect(navLabelKey(sales, ['pos', 'orders'])).toBe('common.sales');
    expect(navLabelKey(sales, [])).toBe('common.sales');
    expect(navLabelKey(sales, ['orders', 'invoicing'])).toBe('common.cash_and_invoices');
  });

  it('the other sections keep their one module and their own name', () => {
    expect(isNavModuleOn(item('orders'), ['pos', 'inventory'])).toBe(false);
    expect(isNavModuleOn(item('orders'), ['orders'])).toBe(true);
    expect(isNavModuleOn(item('dashboard'), ['inventory'])).toBe(true);
    expect(navLabelKey(item('orders'), ['inventory'])).toBe(item('orders').labelKey);
  });
});
