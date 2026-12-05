import { describe, expect, it } from 'vitest';
import { homeLayoutFor } from './homeLayout';

// seen-reports-by-role-study.md, phase 3 (ف12): one «الرئيسية» per job.
describe('homeLayoutFor', () => {
  it('the owner and the system admin: the shop\'s page', () => {
    for (const r of ['owner', 'admin', 'tenant_admin', 'super_admin']) expect(homeLayoutFor(r)).toBe('owner');
  });
  it('the manager and the branch manager: today\'s operations', () => {
    expect(homeLayoutFor('manager')).toBe('manager');
    expect(homeLayoutFor('branch_manager')).toBe('manager');
  });
  it('the accountant and the warehouse keeper: their own', () => {
    expect(homeLayoutFor('accountant')).toBe('accountant');
    expect(homeLayoutFor('warehouse_manager')).toBe('warehouse');
  });
  it('anyone else, or no role known: the shop\'s page, its cards by permission as before', () => {
    for (const r of ['cashier', 'tailor', '', null, undefined]) expect(homeLayoutFor(r)).toBe('owner');
  });
});
