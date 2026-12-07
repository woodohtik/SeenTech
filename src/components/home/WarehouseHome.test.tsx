// @vitest-environment jsdom
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, test, vi } from 'vitest';

// seen-reports-by-role-study.md, section 3.7: the warehouse keeper's «الرئيسية».
let perms: string[] = [];
let failing = false;
vi.mock('../../contexts/StaffContext', () => ({ useStaff: () => ({ currentStaff: { id: 's', role: 'warehouse_manager' } }) }));
vi.mock('../../hooks/usePermissions', () => ({ usePermissions: () => ({ hasPermission: (p: string) => perms.includes(p) }) }));
vi.mock('../../lib/direction', () => ({ useDirection: () => ({ t: (k: string) => k, dir: 'rtl' }) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: any) => (o && typeof o === 'object' ? `${k}:${JSON.stringify(o)}` : k), i18n: { language: 'ar' } }) }));
vi.mock('./QuickActions', () => ({ QuickActions: ({ set }: { set: string }) => <nav data-testid="quick">{set}</nav> }));
vi.mock('../Header', () => ({ default: ({ title }: { title: string }) => <h1>{title}</h1> }));
vi.mock('../PriceDisplay', () => ({ PriceDisplay: ({ amount }: { amount: number }) => <span>{amount}</span> }));
vi.mock('./useWarehouseData', () => ({
  useWarehouseData: (tenant: string) => (failing ? { isError: true, data: undefined } : {
    data: tenant ? {
      low: [{ id: 'i1', name: 'أزرار', unit: 'piece', min: 50, qty: 10 }],
      fabric: [{ fabricId: 'f1', name: 'قطن ياباني', short: 4.5, orders: 2, inStock: 1 }],
      awaiting: [{ id: 'p1', number: 'PO-7', supplier: 'المورد', expected: null }],
      stockTake: { at: '2026-12-01T10:00:00Z', reference: 'ADJ-1', diff: { lines: [{ name: 'خيط', qty: -3, cost: -15 }], netCost: -15 } },
      transfers: [{ id: 't1', status: 'in_transit', from: 'الرئيسي', to: 'الفرع' }],
      remnants: [{ id: 'r1', name: 'بقية صوف', qty: 1.2 }],
    } : undefined,
  }),
}));

import { WarehouseHome } from './WarehouseHome';
afterEach(() => cleanup());
const view = () => render(<MemoryRouter><WarehouseHome tenantId="T" /></MemoryRouter>);

test('low stock, the cloth the orders are short of, purchase orders, the last stocktake, transfers, remnants', () => {
  perms = ['dashboard.inventory', 'suppliers.manage', 'inventory.transfer'];
  view();
  expect(screen.getByTestId('home-low-stock').textContent).toContain('أزرار');
  expect(screen.getByTestId('home-fabric-need').textContent).toContain('قطن ياباني');
  expect(screen.getByTestId('home-awaiting-receipt').textContent).toContain('PO-7');
  expect(screen.getByTestId('home-last-stocktake').textContent).toContain('خيط');
  expect(screen.getByTestId('home-pending-transfers').textContent).toContain('home.transfer_status_in_transit');
  expect(screen.getByTestId('home-remnants').textContent).toContain('بقية صوف');
});

test('each part by its permission', () => {
  perms = ['dashboard.inventory'];
  view();
  expect(screen.getByTestId('home-low-stock')).toBeTruthy();
  expect(screen.queryByTestId('home-awaiting-receipt')).toBeNull();
  expect(screen.queryByTestId('home-pending-transfers')).toBeNull();
});

test('no money in: no sales, no collection', () => {
  perms = ['dashboard.inventory', 'suppliers.manage', 'inventory.transfer'];
  view();
  expect(screen.queryByTestId('home-today-sales')).toBeNull();
  expect(screen.queryByTestId('home-money-by-method')).toBeNull();
});

test('when its figures cannot load it says so, not «loading» forever', () => {
  failing = true;
  perms = ['dashboard.inventory', 'dashboard.revenue', 'reports.tax', 'reports.financial', 'suppliers.manage', 'inventory.transfer'];
  try {
    render(<MemoryRouter><WarehouseHome tenantId="T" /></MemoryRouter>);
    expect(screen.getByText('home.load_failed')).toBeTruthy();
    expect(screen.queryByText('home.loading')).toBeNull();
  } finally { failing = false; }
});

// seen-order-flow-customer-first-task.md, phase 5: the quick tools, above the readings.
test('the quick tools are the first thing under the header', () => {
  const { container } = render(<MemoryRouter><WarehouseHome tenantId="t1" /></MemoryRouter>);
  const quick = screen.getByTestId('quick');
  expect(quick.textContent).toBe('warehouse');
  expect(container.querySelector('h1')!.nextElementSibling).toBe(quick);
});
