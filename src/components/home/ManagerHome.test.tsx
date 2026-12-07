// @vitest-environment jsdom
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

// seen-reports-by-role-study.md, section 3.2: the manager's «الرئيسية».
let perms: string[] = [];
let failing = false;
let ordersModule = true;
const today = new Date();
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const past = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 5);

vi.mock('../../contexts/StaffContext', () => ({ useStaff: () => ({ currentStaff: { id: 's', role: 'manager' } }) }));
vi.mock('../../hooks/usePermissions', () => ({ usePermissions: () => ({ hasPermission: (p: string) => perms.includes(p) }) }));
vi.mock('../../services/verticalService', () => ({ isOrdersModuleOn: () => ordersModule }));
vi.mock('../../hooks/useVerticalConfig', () => ({
  useVerticalConfig: () => ({
    modules: {},
    workflowStages: [
      { stage_key: 'sewing', phase: 'in_progress', sort: 1 },
      { stage_key: 'ready', phase: 'ready', sort: 2 },
    ],
  }),
}));
vi.mock('../../lib/direction', () => ({ useDirection: () => ({ t: (k: string) => k, dir: 'rtl' }) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: any) => (o && typeof o === 'object' && 'count' in o ? `${k}:${o.count}` : k), i18n: { language: 'ar' } }) }));
vi.mock('./QuickActions', () => ({ QuickActions: ({ set }: { set: string }) => <nav data-testid="quick">{set}</nav> }));
vi.mock('../Header', () => ({ default: ({ title }: { title: string }) => <h1>{title}</h1> }));
vi.mock('./cards/TodayAppointmentsCard', () => ({ TodayAppointmentsCard: () => <div>appointments</div> }));
// Phase 5a: the database counts (report_open_order_readings); these are its answers for:
// a (sewing, due today, t1), b (sewing, late, t1), c (ready 5 days, 50 left, no tailor).
vi.mock('./openOrderReadings', async (actual) => ({
  ...(await actual<typeof import('./openOrderReadings')>()),
  useOpenOrderReadings: (tenant: string) => (failing ? { isLoading: false, isError: true, data: undefined } : {
    isLoading: false,
    data: tenant ? {
      raw: {
        today: '',
        due_today: { ids: ['a'], ready: 0 },
        ready_due_today: { ids: [], remaining: 0 },
        late: { ids: ['b', 'c'], by_tailor: [{ tailor_id: 't1', count: 1 }, { tailor_id: null, count: 1 }] },
        ready_not_collected: { ids: ['c'], remaining: 50, days: 3 },
        collect_on_delivery: { ids: ['c'], remaining: 50 },
        workshop_load: [{ tailor_id: 't1', stage_key: 'sewing', count: 2 }],
      },
      orders: new Map([
        ['a', { id: 'a', status: 'sewing', deliveryDate: iso(today), assignedTailorId: 't1', orderNumber: 1, customerName: 'عميل أ' }],
        ['b', { id: 'b', status: 'sewing', deliveryDate: iso(past), assignedTailorId: 't1', orderNumber: 2, customerName: 'عميل ب' }],
        ['c', { id: 'c', status: 'ready', deliveryDate: iso(past), remainingAmount: 50, orderNumber: 3, customerName: 'عميل ج', customerPhone: '0500000000' }],
      ]),
      tailorNames: new Map([['t1', 'الخياط سالم']]),
    } : undefined,
  }),
}));
vi.mock('./useHomeData', () => ({
  useTodayMoney: (tenant: string) => ({ data: tenant ? { netSales: 300, collected: { cash: 200 } } : undefined }),
  useTodayShifts: (tenant: string) => ({ data: tenant ? [{ id: 'x', staffName: 'الكاشير', status: 'open', startTime: '', sales: 200 }] : undefined }),
}));
vi.mock('../PriceDisplay', () => ({ PriceDisplay: ({ amount }: { amount: number }) => <span>{amount}</span> }));

import { ManagerHome } from './ManagerHome';
afterEach(() => cleanup());

test('today\'s operations: due today, late by tailor, ready and not collected, the workshop, the money', () => {
  perms = ['dashboard.orders', 'dashboard.revenue'];
  ordersModule = true;
  render(<ManagerHome tenantId="T" />);
  expect(screen.getByText('home.manager_title')).toBeTruthy();
  expect(screen.getByText('home.due_today_ready:0')).toBeTruthy();
  const late = screen.getByTestId('home-late-by-tailor');
  expect(late.textContent).toContain('الخياط سالم');
  expect(screen.getByTestId('home-ready-not-collected').textContent).toContain('عميل ج');
  expect(screen.getByRole('button', { name: /home.remind/ })).toBeTruthy();
  expect(screen.getByTestId('home-workshop-load').textContent).toContain('الخياط سالم');
  expect(screen.getByTestId('home-today-sales').textContent).toContain('300');
  expect(screen.getByTestId('home-today-shifts').textContent).toContain('الكاشير');
});

test('without dashboard.revenue: no money', () => {
  perms = ['dashboard.orders'];
  ordersModule = true;
  render(<ManagerHome tenantId="T" />);
  expect(screen.queryByTestId('home-today-sales')).toBeNull();
  expect(screen.queryByTestId('home-today-shifts')).toBeNull();
  expect(screen.getByTestId('home-workshop-load')).toBeTruthy();
});

test('with the orders module off: no orders\' parts', () => {
  perms = ['dashboard.orders', 'dashboard.revenue'];
  ordersModule = false;
  render(<ManagerHome tenantId="T" />);
  expect(screen.queryByTestId('home-workshop-load')).toBeNull();
  expect(screen.getByTestId('home-today-sales')).toBeTruthy();
});

test('when the orders cannot load it says so, not «nothing late»', () => {
  failing = true;
  perms = ['dashboard.orders', 'dashboard.revenue'];
  ordersModule = true;
  try {
    render(<ManagerHome tenantId="T" />);
    expect(screen.getByText('home.load_failed')).toBeTruthy();
    expect(screen.queryByText('home.nothing_late')).toBeNull();
    expect(screen.queryByText('home.nothing_waiting')).toBeNull();
  } finally { failing = false; }
});

// seen-order-flow-customer-first-task.md, phase 5: the quick tools, above the readings.
test('the quick tools are the first thing under the header', () => {
  const { container } = render(<ManagerHome tenantId="t1" />);
  const quick = screen.getByTestId('quick');
  expect(quick.textContent).toBe('counter');
  expect(container.querySelector('h1')!.nextElementSibling).toBe(quick);
});
