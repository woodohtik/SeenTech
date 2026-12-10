import { describe, expect, test } from 'vitest';
import { buildShopRows, filterShopRows, shopCounts } from './shopRows';
import type { Tenant } from '../../types';

const NOW = new Date('2026-12-10T12:00:00Z');
const day = (n: number) => new Date(NOW.getTime() + n * 86_400_000).toISOString();
const shop = (id: string, extra: Partial<Tenant> & Record<string, unknown> = {}): Tenant => ({
  id, name: `محل ${id}`, ownerEmail: `${id}@x.com`, phone: '', status: 'active', planId: 'free',
  inventoryStrategy: 'centralized', createdAt: day(-30), ...extra,
} as Tenant);

const tenants = [
  shop('paid', { planId: 'basic', subscription_status: 'active', is_trial: false, subscription_end_date: day(200) }),
  shop('unpaid', { planId: 'basic', subscription_status: 'active', is_trial: false, subscription_end_date: day(100) }),
  shop('soon', { subscription_status: 'trial', is_trial: true, trial_ends_at: day(2) }),
  shop('trial', { subscription_status: 'trial', is_trial: true, trial_ends_at: day(10) }),
  shop('locked', { subscription_status: 'locked', is_trial: true, trial_ends_at: day(-5) }),
  shop('test', { isTest: true, subscription_status: 'trial', is_trial: true, trial_ends_at: day(1) }),
  shop('trashed', { trashedAt: day(-1) }),
];
const rows = buildShopRows(tenants, ['unpaid'], NOW);

// seen-superadmin-audit-2026-12-10-task.md, phase 1 item 10 and phase 2 items 2-4.
test('a trashed shop is not on the list; each row carries its flags', () => {
  expect(rows.map((r) => r.tenant.id)).not.toContain('trashed');
  expect(rows.find((r) => r.tenant.id === 'unpaid')?.unpaid).toBe(true);
  expect(rows.find((r) => r.tenant.id === 'paid')?.unpaid).toBe(false);
  expect(rows.find((r) => r.tenant.id === 'test')?.isTest).toBe(true);
});

describe('shopCounts', () => {
  test('paid, on a trial, ending within 3 days, locked -- test shops left out', () => {
    expect(shopCounts(rows)).toEqual({ paid: 2, trial: 2, endingSoon: 1, locked: 1 });
  });
});

describe('filterShopRows', () => {
  test('test shops hidden by default (the switch is on)', () => {
    expect(filterShopRows(rows, { search: '', hideTest: true, unpaidOnly: false }).map((r) => r.tenant.id)).not.toContain('test');
    expect(filterShopRows(rows, { search: '', hideTest: false, unpaidOnly: false }).map((r) => r.tenant.id)).toContain('test');
  });
  test('«باقة مدفوعة بدون دفعة» only', () => {
    expect(filterShopRows(rows, { search: '', hideTest: true, unpaidOnly: true }).map((r) => r.tenant.id)).toEqual(['unpaid']);
  });
  test('search by name, email or phone', () => {
    expect(filterShopRows(rows, { search: 'SOON@', hideTest: true, unpaidOnly: false }).map((r) => r.tenant.id)).toEqual(['soon']);
  });
});
