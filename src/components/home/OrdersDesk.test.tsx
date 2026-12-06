// @vitest-environment jsdom
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

// seen-reports-by-role-study.md, section 3.4: the cashier's «مكتب الطلبات».
let failing = false;
const today = new Date();
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const past = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 5);

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));
vi.mock('../../hooks/useVerticalConfig', () => ({
  useVerticalConfig: () => ({ workflowStages: [{ stage_key: 'sewing', phase: 'in_progress', sort: 1 }, { stage_key: 'ready', phase: 'ready', sort: 2 }] }),
}));
vi.mock('./cards/TodayAppointmentsCard', () => ({ TodayAppointmentsCard: () => <div>fittings-today</div> }));
vi.mock('../PriceDisplay', () => ({ PriceDisplay: ({ amount }: { amount: number }) => <span>{amount}</span> }));
// Phase 5a: the database's answers (report_open_order_readings) for: a (ready, due today),
// b (ready 5 days, 75 left), c (sewing, due today) -- c is on no list.
vi.mock('./openOrderReadings', async (actual) => ({
  ...(await actual<typeof import('./openOrderReadings')>()),
  useOpenOrderReadings: () => (failing ? { isLoading: false, isError: true, data: undefined } : {
    isLoading: false,
    data: {
      raw: {
        today: '',
        due_today: { ids: ['a', 'c'], ready: 1 },
        ready_due_today: { ids: ['a'], remaining: 0 },
        late: { ids: ['b'], by_tailor: [{ tailor_id: null, count: 1 }] },
        ready_not_collected: { ids: ['b'], remaining: 75, days: 3 },
        collect_on_delivery: { ids: ['b'], remaining: 75 },
        workshop_load: [{ tailor_id: null, stage_key: 'sewing', count: 1 }],
      },
      orders: new Map([
        ['a', { id: 'a', status: 'ready', deliveryDate: iso(today), remainingAmount: 0, orderNumber: 1, customerName: 'جاهز اليوم', customerPhone: '0500000001' }],
        ['b', { id: 'b', status: 'ready', deliveryDate: iso(past), remainingAmount: 75, orderNumber: 2, customerName: 'عليه باقي' }],
        ['c', { id: 'c', status: 'sewing', deliveryDate: iso(today), remainingAmount: 20, orderNumber: 3, customerName: 'لسا يخيط' }],
      ]),
      tailorNames: new Map(),
    },
  }),
}));

import { OrdersDesk } from './OrdersDesk';
afterEach(() => cleanup());

test('ready today, to collect on hand-over, ready for 3 days, today\'s fittings', () => {
  render(<OrdersDesk tenantId="T" />);
  expect(screen.getByTestId('desk-ready-today').textContent).toContain('جاهز اليوم');
  expect(screen.getByTestId('desk-ready-today').textContent).not.toContain('لسا يخيط');
  const collect = screen.getByTestId('desk-collect');
  expect(collect.textContent).toContain('عليه باقي');
  expect(collect.textContent).toContain('75');
  expect(collect.textContent).not.toContain('لسا يخيط');
  expect(screen.getByTestId('desk-ready-waiting').textContent).toContain('عليه باقي');
  expect(screen.getByText('fittings-today')).toBeTruthy();
  expect(screen.getAllByRole('button', { name: /home.remind/ }).length).toBeGreaterThan(0);
});

test('when the orders cannot load it says so, not «nothing late»', () => {
  failing = true;
  try {
    render(<OrdersDesk tenantId="T" />);
    expect(screen.getByText('home.load_failed')).toBeTruthy();
    expect(screen.queryByText('home.nothing_late')).toBeNull();
    expect(screen.queryByText('home.nothing_waiting')).toBeNull();
  } finally { failing = false; }
});
