// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, expect, test, vi } from 'vitest';

// seen-reports-by-role-study.md, sections 3.5 and 3.6 (phase 4): «شغلي».
const today = new Date();
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const past = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 3);
let canCut = false;
let failing = false;
let mine = { has: true, settled: true };
const rpc = vi.fn(async () => ({ error: null }));

vi.mock('../../contexts/StaffContext', () => ({ useStaff: () => ({ currentStaff: { id: 'T1', role: 'tailor' } }) }));
vi.mock('../../contexts/ToastContext', () => ({ useToast: () => ({ success: vi.fn(), handleError: vi.fn() }) }));
vi.mock('../../lib/direction', () => ({ useDirection: () => ({ dir: 'rtl' }) }));
vi.mock('../../lib/supabase/client', () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...(a as [])) } }));
vi.mock('@tanstack/react-query', () => ({ useQueryClient: () => ({ invalidateQueries: vi.fn() }) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: any) => (o && typeof o === 'object' ? `${k}:${JSON.stringify(o)}` : k), i18n: { language: 'ar' } }) }));
vi.mock('../Header', () => ({ default: ({ title, children }: { title: string; children?: React.ReactNode }) => <div><h1>{title}</h1>{children}</div> }));
vi.mock('../PriceDisplay', () => ({ PriceDisplay: ({ amount }: { amount: number }) => <span>{amount}</span> }));
vi.mock('../../hooks/useVerticalConfig', () => ({
  useVerticalConfig: () => ({ workflowStages: [
    { stage_key: 'cutting', phase: 'in_progress', sort: 1, label_ar: 'قص' }, { stage_key: 'sewing', phase: 'in_progress', sort: 2, label_ar: 'خياطة' }, { stage_key: 'ready', phase: 'ready', sort: 3, label_ar: 'جاهز' },
  ] }),
}));
vi.mock('./useHasMyWork', () => ({ useHasMyWork: () => mine }));
vi.mock('../orders/OrdersTabs', () => ({ OrdersTabs: ({ active }: { active: string }) => <nav data-testid="tabs">{active}</nav> }));
vi.mock('./useMyWork', () => ({
  useCanCut: () => ({ data: canCut, isError: false }),
  useMyWork: () => (failing ? { isError: true, data: undefined } : {
    isError: false,
    data: {
      orders: [
        { id: 'a', orderNumber: 11, customerName: 'عميل اليوم', status: 'sewing', deliveryDate: iso(today), pieces: 2 },
        { id: 'b', orderNumber: 12, customerName: 'عميل متأخر', status: 'cutting', deliveryDate: iso(past), pieces: 1 },
      ],
      readyRows: [{ order_id: 'x', at: today.toISOString() }],
      readyPieces: new Map([['x', 3]]),
      alterations: [{ id: 'alt1', reason: 'الكم طويل', createdAt: today.toISOString(), doneAt: null, orderNumber: '9', customerName: 'رجع' }],
      commission: { amount: 120, pieces: 6 },
      cutting: canCut ? {
        orders: [{ id: 'b', orderNumber: 12, customerName: 'عميل متأخر', status: 'cutting', deliveryDate: iso(past), pieces: 1 }],
        lines: [{ order_id: 'b', fabric_id: 'f1', consumed_meters: 3.5 }],
        fabricNames: new Map([['f1', 'قطن ياباني']]), shortOrders: new Set(['b']), cutToday: 4,
      } : null,
    },
  }),
}));

import MyWork from './MyWork';
afterEach(() => { cleanup(); rpc.mockClear(); canCut = false; failing = false; mine = { has: true, settled: true }; });
const view = () => render(
  <MemoryRouter initialEntries={['/my-work']}>
    <Routes>
      <Route path="/my-work" element={<MyWork tenantId="T" />} />
      <Route path="/orders" element={<p>the orders page</p>} />
    </Routes>
  </MemoryRouter>,
);

test('my orders by stage, due today and tomorrow, my late orders, what I finished, my commission', () => {
  view();
  expect(screen.getByTestId('my-by-stage').textContent).toContain('خياطة');
  expect(screen.getByTestId('my-due-soon').textContent).toContain('عميل اليوم');
  expect(screen.getByTestId('my-late').textContent).toContain('عميل متأخر');
  expect(document.getElementById('my-done-today')?.textContent).toContain('"count":3');
  expect(document.getElementById('my-commission')?.textContent).toContain('120');
  expect(screen.queryByTestId('my-cutting')).toBeNull();
});

test('what came back to me for alteration: I mark it done', async () => {
  view();
  fireEvent.click(screen.getByRole('button', { name: 'orders.alterations.finish' }));
  await waitFor(() => expect(rpc).toHaveBeenCalledWith('finish_order_alteration', { p_id: 'alt1' }));
});

test('with «يقص»: the orders to cut, their cloth and metres, the short one marked', () => {
  canCut = true;
  view();
  const cut = screen.getByTestId('my-cutting');
  expect(cut.textContent).toContain('قطن ياباني');
  expect(cut.querySelector('[data-short]')).toBeTruthy();
});

test('when it cannot load it says so', () => {
  failing = true;
  view();
  expect(screen.getByText('my_work.load_failed')).toBeTruthy();
});

// seen-quick-start-and-no-scroll-order-task.md, phase 2: «شغلي» is a tab inside «الطلبات».
test('the page is the orders\' page on its «شغلي» tab: their title, their tabs', () => {
  view();
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('common.orders');
  expect(screen.getByTestId('tabs').textContent).toBe('my_work');
  expect(screen.queryByText('my_work.open_orders')).toBeNull();
});

test('opened by its link by someone with no work: the orders instead', () => {
  mine = { has: false, settled: true };
  view();
  expect(screen.getByText('the orders page')).toBeTruthy();
  expect(screen.queryByTestId('my-work')).toBeNull();
});

test('nobody is sent away before the answer is known', () => {
  mine = { has: false, settled: false };
  view();
  expect(screen.getByTestId('my-work')).toBeTruthy();
});
