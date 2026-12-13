// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

// seen-role-readings-gaps-task.md, Q1: the owner's «الرئيسية», in its order.
let perms: string[] = [];
let role = 'owner';
let branchRows: Array<{ id: string; name: string; netSales: number; late: number; delivered: number; onTime: number }> = [];

vi.mock('../../contexts/StaffContext', () => ({ useStaff: () => ({ currentStaff: { id: 's', role } }) }));
vi.mock('../../hooks/usePermissions', () => ({ usePermissions: () => ({ hasPermission: (p: string) => perms.includes(p) }) }));
vi.mock('../../services/verticalService', () => ({ isOrdersModuleOn: () => true }));
vi.mock('../../hooks/useVerticalConfig', () => ({ useVerticalConfig: () => ({ modules: {}, workflowStages: [{ stage_key: 'sewing', phase: 'in_progress', sort: 1 }] }) }));
vi.mock('../../lib/direction', () => ({ useDirection: () => ({ dir: 'rtl' }) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: any) => (o && typeof o === 'object' && 'count' in o ? `${k}:${o.count}` : k), i18n: { language: 'ar' } }) }));
vi.mock('@tanstack/react-query', () => ({ useQuery: () => ({ data: { name: 'محل' } }) }));
vi.mock('../Header', () => ({ default: ({ title, children }: { title: string; children?: React.ReactNode }) => <div><h2>{title}</h2>{children}</div> }));
vi.mock('./ReferralButton', () => ({ ReferralButton: () => <button data-referral-button>gift</button> }));
vi.mock('./owner/NotificationsBell', () => ({ NotificationsBell: () => <button aria-label="dashboard.notifications">bell</button> }));
vi.mock('./owner/DeleteTestDataButton', () => ({ DeleteTestDataButton: () => <button data-test-tool>delete</button> }));
vi.mock('./owner/SubscriptionNotice', () => ({ SubscriptionNotice: () => <div data-testid="home-subscription-notice" /> }));
vi.mock('./owner/OwnerRevenueSection', () => ({ OwnerRevenueSection: () => <section data-testid="owner-revenue-chart" /> }));
vi.mock('../PriceDisplay', () => ({ PriceDisplay: ({ amount }: { amount: number }) => <span>{amount}</span> }));
vi.mock('./cards/OrdersListDialog', () => ({ OrdersListDialog: ({ orders }: { orders: Array<{ id: string; customerName: string }> }) => <ul data-testid="late-list">{orders.map((o) => <li key={o.id}>{o.customerName}</li>)}</ul> }));
vi.mock('./openOrderReadings', async (actual) => ({
  ...(await actual<typeof import('./openOrderReadings')>()),
  useOpenOrderReadings: (tenant: string) => ({
    data: tenant ? {
      raw: {
        today: '', due_today: { ids: [], ready: 0 }, ready_due_today: { ids: [], remaining: 0 },
        late: { ids: ['b', 'c'], by_tailor: [{ tailor_id: null, count: 2 }] },
        ready_not_collected: { ids: ['d'], remaining: 30, days: 3 },
        collect_on_delivery: { ids: [], remaining: 0 }, workshop_load: [],
      },
      orders: new Map([
        ['b', { id: 'b', status: 'sewing', remainingAmount: 70, orderNumber: 2, customerName: 'عميل ب' }],
        ['c', { id: 'c', status: 'sewing', remainingAmount: 50, orderNumber: 3, customerName: 'عميل ج' }],
        ['d', { id: 'd', status: 'ready', remainingAmount: 30, orderNumber: 4, customerName: 'عميل د' }],
      ]),
      tailorNames: new Map(),
    } : undefined,
  }),
}));
vi.mock('./owner/ownerReadings', async (actual) => ({
  ...(await actual<typeof import('./owner/ownerReadings')>()),
  useTodayVsLastWeek: (tenant: string) => ({
    data: tenant ? {
      today: { netSales: 200, collected: { cash: 130 }, aging: { upTo30: 552.5, upTo60: 0, over60: 0, total: 552.5 } },
      lastWeek: { netSales: 160, collected: {}, aging: { upTo30: 0, upTo60: 0, over60: 0, total: 0 } },
      lastWeekDay: '2026-12-03', change: 25,
    } : undefined,
  }),
  useBranchComparison: (tenant: string) => ({ data: tenant ? branchRows : undefined }),
}));
vi.mock('../reports/useReportsData', () => ({
  useReportsData: (_tenant: string, enabled: boolean) => ({
    data: enabled ? { orders: [{ id: 'o', status: 'delivered', orderDate: new Date().toISOString(), totalAmount: 115, taxAmount: 15, items: [] }], purchaseOrders: [], shiftPayouts: [] } : undefined,
  }),
}));

import { OwnerHome } from './OwnerHome';
afterEach(() => { cleanup(); perms = []; role = 'owner'; branchRows = []; });

const ALL = ['dashboard.view', 'dashboard.revenue', 'dashboard.orders', 'dashboard.customers', 'dashboard.inventory'];
const order = () => [...document.querySelectorAll('[data-testid]')].map((e) => e.getAttribute('data-testid')).filter((id) => id !== 'owner-home' && id !== 'owner-change');

test('the cards in Q1\'s order, the chart last, nothing else', () => {
  perms = ALL;
  render(<OwnerHome tenantId="T" />);
  expect(order()).toEqual([
    'home-subscription-notice',
    // seen-readings-design-task.md, Q2: the numbers first, then the lists, each in Q1's order.
    'owner-today-vs-last-week', 'owner-collected-today', 'owner-late', 'owner-profit-margin',
    'home-debt-aging', 'home-ready-not-collected',
    'owner-revenue-chart',
  ]);
  // «يحتاج انتباهك» and «ملخص الأسبوع» stay off (Q3); the old page's numbers are in the reports (Q2).
  expect(screen.queryByTestId('home-attention')).toBeNull();
  expect(screen.queryByTestId('home-weekly')).toBeNull();
  expect(screen.getByRole('heading', { level: 2, name: 'dashboard.title' })).toBeTruthy();
});

test('today against the same day last week: the arrow and the percent', () => {
  perms = ALL;
  render(<OwnerHome tenantId="T" />);
  expect(screen.getByTestId('owner-change').textContent).toContain('+25%');
  expect(screen.getByTestId('owner-today-vs-last-week').textContent).toContain('160');
});

test('money in today: cash, network and transfer, each shown', () => {
  perms = ALL;
  render(<OwnerHome tenantId="T" />);
  const card = screen.getByTestId('owner-collected-today').textContent!;
  for (const m of ['common.payment_methods.cash', 'common.payment_methods.network', 'common.payment_methods.bank_transfer']) expect(card).toContain(m);
  expect(card).toContain('130');
});

test('the late orders: how many and what they still owe, and the list on a tap', () => {
  perms = ALL;
  render(<OwnerHome tenantId="T" />);
  const card = screen.getByTestId('owner-late');
  expect(card.textContent).toContain('home.owner.late_count:2');
  expect(card.textContent).toContain('120');
  fireEvent.click(screen.getByText('home.open_list'));
  expect(screen.getByTestId('late-list').textContent).toContain('عميل ب');
});

test('ready and not collected: the count and what is owed', () => {
  perms = ALL;
  render(<OwnerHome tenantId="T" />);
  const card = screen.getByTestId('home-ready-not-collected').textContent!;
  expect(card).toContain('home.owner.ready_count:1');
  expect(card).toContain('30');
});

test('the month\'s margin, the reports\' calculation', () => {
  perms = ALL;
  render(<OwnerHome tenantId="T" />);
  // 115 with 15 VAT, no cost: 100% of 100.
  expect(screen.getByTestId('owner-profit-margin').textContent).toContain('100.0%');
});

test('the branches side by side only with more than one', () => {
  perms = ALL;
  branchRows = [{ id: 'a', name: 'الفرع أ', netSales: 100, late: 1, delivered: 4, onTime: 3 }];
  render(<OwnerHome tenantId="T" />);
  expect(screen.queryByTestId('owner-branches')).toBeNull();
  cleanup();
  branchRows = [...branchRows, { id: 'b', name: 'الفرع ب', netSales: 50, late: 0, delivered: 0, onTime: 0 }];
  render(<OwnerHome tenantId="T" />);
  const card = screen.getByTestId('owner-branches').textContent!;
  expect(card).toContain('الفرع أ');
  expect(card).toContain('75%');
  expect(card).toContain('الفرع ب');
  expect(order().indexOf('owner-branches')).toBe(order().indexOf('owner-revenue-chart') - 1);
});

test('each card by its own permission', () => {
  perms = ['dashboard.view', 'dashboard.orders'];
  render(<OwnerHome tenantId="T" />);
  expect(screen.queryByTestId('owner-today-vs-last-week')).toBeNull();
  expect(screen.queryByTestId('owner-profit-margin')).toBeNull();
  expect(screen.queryByTestId('owner-revenue-chart')).toBeNull();
  expect(screen.getByTestId('owner-late')).toBeTruthy();
});

test('the admin: the same page without the subscription', () => {
  perms = ALL;
  role = 'admin';
  render(<OwnerHome tenantId="T" />);
  expect(screen.queryByTestId('home-subscription-notice')).toBeNull();
  expect(screen.getByTestId('owner-today-vs-last-week')).toBeTruthy();
});

test('the gift sits before the bell, next to it', () => {
  perms = ALL;
  render(<OwnerHome tenantId="T" />);
  const gift = document.querySelector('[data-referral-button]')!;
  expect(gift.nextElementSibling?.getAttribute('aria-label')).toBe('dashboard.notifications');
});
