import { describe, expect, it } from 'vitest';
import matrix from '../../shared/permissionsMatrix.json';
import { dashboardAccess } from './dashboardAccess';

/**
 * seen-reports-by-role-study.md, ف2: three home page cards were shown with the
 * general «dashboard.view» -- the accountant and the warehouse saw the orders
 * and customers counts, the cashier the stock alerts. Each card now needs its
 * own permission.
 */
const roles = matrix.roles as Record<string, string[]>;
const forRole = (role: string, ordersOn = true) => dashboardAccess((p: string) => roles[role].includes(p), ordersOn);

describe('dashboardAccess', () => {
  it('the accountant: revenue only', () => {
    expect(forRole('accountant')).toEqual({ revenue: true, orders: false, inventory: false, customers: false, debts: true });
  });
  it('the warehouse: stock only', () => {
    expect(forRole('warehouse_manager')).toEqual({ revenue: false, orders: false, inventory: true, customers: false, debts: false });
  });
  it('the cashier: no stock alerts', () => {
    expect(forRole('cashier').inventory).toBe(false);
  });
  it('the owner and the manager: everything', () => {
    expect(forRole('owner')).toEqual({ revenue: true, orders: true, inventory: true, customers: true, debts: true });
    expect(forRole('manager')).toEqual({ revenue: true, orders: true, inventory: true, customers: true, debts: true });
  });
  it('a shop that takes no orders shows no order cards', () => {
    expect(forRole('owner', false).orders).toBe(false);
  });
  it('dashboard.view alone opens no card', () => {
    expect(dashboardAccess((p: string) => p === 'dashboard.view', true)).toEqual({ revenue: false, orders: false, inventory: false, customers: false, debts: false });
  });
  // ف9: the balances past due, for every activity (men's tailoring had none);
  // amounts of money -- with the revenue, not to the cashier.
  it('the debts past due: with the revenue permission, not for the cashier', () => {
    expect(forRole('accountant').debts).toBe(true);
    expect(forRole('cashier').debts).toBe(false);
    expect(forRole('tailor').debts).toBe(false);
  });
});
