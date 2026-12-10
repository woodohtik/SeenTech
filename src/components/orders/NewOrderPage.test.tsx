// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';

const formProps = vi.fn();
const mounts = vi.fn();
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('../TailoringOrderForm', () => {
  function FormStub(p: any) {
    formProps(p);
    React.useEffect(() => { mounts(); }, []);
    return (
      <div data-testid="form">
        <p data-testid="form-customer">{p.initialCustomerId}</p>
        <p data-testid="form-line">{String(p.measureLine)}</p>
        <button onClick={p.onClose}>close</button>
        <button onClick={p.onCancel}>cancel</button>
        <button onClick={() => { p.onCreated?.({ id: 'o9' }, { queuedOffline: true }); p.onClose(); }}>save</button>
        <button onClick={() => p.onCreated?.({ id: 'o9' }, { queuedOffline: false })}>save-receipt</button>
        <button onClick={p.onChangeCustomer}>change-customer</button>
        <button onClick={p.onNewOrder}>new-order</button>
        <button onClick={() => p.onMeasureLine(1)}>open-line</button>
        <button onClick={() => p.onMeasureLine(null)}>close-line</button>
      </div>
    );
  }
  return { default: FormStub };
});
vi.mock('./OrderCustomerPick', () => ({
  OrderCustomerPick: (p: any) => (
    <div data-testid="pick">
      <p data-testid="pick-back">{p.backLabel}</p>
      <button onClick={() => p.onPick('c7')}>pick-c7</button>
      <button onClick={p.onBack}>pick-back</button>
    </div>
  ),
}));

import NewOrderPage, { newOrderBackTo, newOrderPath, takeCreatedOrder } from './NewOrderPage';

afterEach(() => { cleanup(); formProps.mockClear(); mounts.mockClear(); });

let goBack: () => void = () => undefined;
function Where() {
  const l = useLocation();
  const { steps: _s, rooted: _r, ...rest } = (l.state ?? {}) as Record<string, unknown>;
  return <p data-testid="where">{l.pathname}{l.search}|{JSON.stringify(l.state === null ? null : rest)}</p>;
}
function Back() { const n = useNavigate(); goBack = () => n(-1); return null; }
const at = (entries: any[]) => render(
  <MemoryRouter initialEntries={entries} initialIndex={entries.length - 1}>
    <Back />
    <Routes>
      <Route path="/orders/new" element={<><NewOrderPage tenantId="t1" /><Where /></>} />
      <Route path="*" element={<Where />} />
    </Routes>
  </MemoryRouter>,
);
const where = () => screen.getByTestId('where').textContent;
const lastProps = () => formProps.mock.calls.at(-1)![0];
const press = (name: string) => fireEvent.click(screen.getByText(name));

// seen-order-page-no-scroll-task.md: the new order is the page /orders/new.
describe('NewOrderPage', () => {
  it('where it goes back to', () => {
    expect(newOrderBackTo('pos')).toBe('/sales');
    expect(newOrderBackTo('customers')).toBe('/customers');
    expect(newOrderBackTo('orders')).toBe('/orders');
    expect(newOrderBackTo('home')).toBe('/dashboard');
    expect(newOrderBackTo('start')).toBe('/start');
    expect(newOrderPath('start', 'c1')).toBe('/orders/new?from=start&customerId=c1');
    expect(newOrderBackTo(null)).toBe('/orders');
  });
  it('the link to it', () => {
    expect(newOrderPath('pos')).toBe('/orders/new?from=pos');
    expect(newOrderPath('customers', 'c 1')).toBe('/orders/new?from=customers&customerId=c+1');
  });
  it('passes the customer and «كرر الطلب»\'s lines to the one form, with its receipt', () => {
    at([{ pathname: '/orders/new', search: '?from=pos&customerId=c1', state: { lines: [{ garmentType: 'ثوب' }] } }]);
    const p = formProps.mock.calls[0][0];
    expect([p.tenantId, p.initialCustomerId, p.initialLines, p.showReceipt]).toEqual(['t1', 'c1', [{ garmentType: 'ثوب' }], true]);
  });
  it('the form\'s way back is named by where it was opened from', () => {
    at(['/orders/new?from=customers&customerId=c1']);
    expect(formProps.mock.calls[0][0].backLabel).toBe('orders.back_to_customers');
  });
  it('× opened from the orders list: back there', () => {
    at(['/orders', '/orders/new?from=orders&customerId=c1']);
    press('close');
    expect(where()).toBe('/orders|null');
  });
  it('× opened by a link (nothing behind it): the page it names', () => {
    at(['/orders/new?from=customers&customerId=c1']);
    press('close');
    expect(where()).toBe('/customers|null');
  });
  it('saved from the customers: to the orders list, which puts it first (offline too)', () => {
    at(['/customers', '/orders/new?from=customers&customerId=c1']);
    press('save');
    expect(where()).toBe('/orders|{"createdOrder":{"order":{"id":"o9"},"queuedOffline":true}}');
  });
  // seen-quick-start-and-no-scroll-order-task.md, phase 1 (question 7): started from «الوصول السريع», back to it.
  it('saved from «الوصول السريع»: back to it, not to the orders list', () => {
    at(['/start', '/orders/new?from=start&customerId=c1']);
    press('save');
    expect(where()).toBe('/start|null');
  });
  it('cancelled from «الوصول السريع»: back to it, and its way back says so', () => {
    at(['/orders/new?from=start']);
    expect(screen.getByTestId('pick-back').textContent).toBe('orders.back_to_start');
    press('pick-back');
    expect(where()).toBe('/start|null');
  });
});

// seen-order-flow-customer-first-task.md, phases 1, 3 and 4.
describe('«طلب جديد» in steps', () => {
  it('with no customer in the address: the customer first, and no order form yet', () => {
    at(['/orders', '/orders/new?from=orders']);
    expect(screen.getByTestId('pick')).toBeTruthy();
    expect(screen.queryByTestId('form')).toBeNull();
    expect(screen.getByTestId('pick-back').textContent).toBe('orders.back_to_orders');
  });

  it('choosing puts the customer in the address and opens the order; its way back is the pick', () => {
    at(['/orders', '/orders/new?from=orders']);
    press('pick-c7');
    expect(where()).toBe('/orders/new?from=orders&customerId=c7|{}');
    expect(screen.queryByTestId('pick')).toBeNull();
    expect(lastProps().initialCustomerId).toBe('c7');
    expect(lastProps().backLabel).toBe('orders.back_to_pick');
    press('close');
    expect(where()).toBe('/orders/new?from=orders|null');
    expect(screen.getByTestId('pick')).toBeTruthy();
  });

  it('the pick\'s own way back leaves to where the staff member came from', () => {
    at(['/dashboard', '/orders/new?from=home']);
    press('pick-back');
    expect(where()).toBe('/dashboard|null');
  });

  it('«إلغاء» on the order leaves the steps altogether, past the pick', () => {
    at(['/orders', '/orders/new?from=orders']);
    press('pick-c7');
    press('cancel');
    expect(where()).toBe('/orders|null');
  });

  it('opened by a link, «إلغاء» goes to the page the link names', () => {
    at(['/orders/new?from=customers']);
    press('pick-c7');
    press('cancel');
    expect(where()).toBe('/customers|null');
  });

  it('opened with a customer («كرر الطلب», the customers page): straight to the order', () => {
    at([{ pathname: '/orders/new', search: '?from=orders&customerId=c1', state: { lines: [{ garmentType: 'ثوب' }] } }]);
    expect(screen.queryByTestId('pick')).toBeNull();
    expect(lastProps().initialLines).toEqual([{ garmentType: 'ثوب' }]);
  });

  it('«تغيير العميل»: the pick over the same order, which stays loaded and gets the new customer', async () => {
    at(['/orders', '/orders/new?from=orders&customerId=c1']);
    press('change-customer');
    expect(where()).toBe('/orders/new?from=orders&customerId=c1&pick=1|{}');
    expect(screen.getByTestId('pick')).toBeTruthy();
    expect(screen.getByTestId('pick-back').textContent).toBe('orders.back_to_order');
    // The order is still there, hidden: its lines are not lost.
    expect(screen.getByTestId('form').parentElement!.hidden).toBe(true);
    expect(lastProps().behind).toBe(true);
    await act(async () => { press('pick-c7'); });
    expect(where()).toBe('/orders/new?from=orders&customerId=c7|{}');
    expect(screen.queryByTestId('pick')).toBeNull();
    expect(screen.getByTestId('form').parentElement!.hidden).toBe(false);
    expect(screen.getByTestId('form-customer').textContent).toBe('c7');
    expect(mounts).toHaveBeenCalledTimes(1);
    // One step for the order, whoever its customer: back leaves it.
    press('close');
    expect(where()).toBe('/orders|null');
  });

  it('«تغيير العميل» then back: the same order and customer', () => {
    at(['/orders', '/orders/new?from=orders&customerId=c1']);
    press('change-customer');
    press('pick-back');
    expect(where()).toBe('/orders/new?from=orders&customerId=c1|null');
    expect(screen.getByTestId('form').parentElement!.hidden).toBe(false);
    expect(mounts).toHaveBeenCalledTimes(1);
  });

  it('a piece\'s page is its own address over the same order; the browser\'s back returns to the order', () => {
    at(['/orders', '/orders/new?from=orders&customerId=c1']);
    press('open-line');
    expect(where()).toBe('/orders/new?from=orders&customerId=c1&line=1|{}');
    expect(screen.getByTestId('form-line').textContent).toBe('1');
    act(() => goBack());
    expect(where()).toBe('/orders/new?from=orders&customerId=c1|null');
    expect(screen.getByTestId('form-line').textContent).toBe('null');
    expect(mounts).toHaveBeenCalledTimes(1);
  });

  it('closing a piece\'s page from the page itself is the same step back', () => {
    at(['/orders', '/orders/new?from=orders&customerId=c1']);
    press('open-line');
    press('close-line');
    expect(where()).toBe('/orders/new?from=orders&customerId=c1|null');
  });

  it("opened by a link on a piece's page or on the pick: closing them stays on the order", () => {
    at(['/orders/new?from=orders&customerId=c1&line=0']);
    expect(screen.getByTestId('form-line').textContent).toBe('0');
    press('close-line');
    expect(where()).toBe('/orders/new?from=orders&customerId=c1|null');
    cleanup();
    at(['/orders/new?from=orders&customerId=c1&pick=1']);
    press('pick-c7');
    expect(where()).toBe('/orders/new?from=orders&customerId=c7|null');
    expect(screen.queryByTestId('pick')).toBeNull();
  });

  it('saved after the pick: to the orders list, not back to the pick', () => {
    at(['/orders', '/orders/new?from=orders']);
    press('pick-c7');
    press('save');
    expect(where()).toBe('/orders|{"createdOrder":{"order":{"id":"o9"},"queuedOffline":true}}');
  });

  it('from the till, a saved order\'s «إغلاق» leaves to the till, past the pick', () => {
    at(['/sales', '/orders/new?from=pos']);
    press('pick-c7');
    fireEvent.click(screen.getByText('save'));
    expect(where()).toBe('/sales|null');
  });

  it("from the till, the saved order's receipt names the till as its way back, not the pick", () => {
    at(['/sales', '/orders/new?from=pos']);
    press('pick-c7');
    expect(lastProps().backLabel).toBe('orders.back_to_pick');
    press('save-receipt');
    expect(lastProps().backLabel).toBe('orders.back_to_pos');
    press('close');
    expect(where()).toBe('/sales|null');
  });
});

describe('the orders list after a save (takeCreatedOrder)', () => {
  const handoff = (queuedOffline: boolean) => ({ order: { id: 'o9' }, queuedOffline });
  it('saved online: never the save reply (no ids on its lines) -- the list reads the server again', () => {
    expect(takeCreatedOrder(handoff(false))).toBe(false);
  });
  it('saved offline, so not on the server yet: put first', () => {
    expect(takeCreatedOrder(handoff(true))).toBe(true);
  });
});

// seen-remove-pos-mens-tailoring-task.md, phase 3: the receipt after any order.
describe('the summary with «طباعة الإيصال» after any order', () => {
  for (const from of ['orders', 'customers', 'home', 'start', 'pos']) {
    it(`an order started from «${from}» gets it`, () => {
      at([`/orders/new?from=${from}&customerId=c1`]);
      expect(lastProps().showReceipt).toBe(true);
    });
  }

  it('«تم» goes where a saved order went before: the orders list, with the order it made', () => {
    at(['/orders', '/orders/new?from=orders']);
    press('pick-c7');
    press('save-receipt');
    press('close');
    expect(where()).toBe('/orders|{"createdOrder":{"order":{"id":"o9"},"queuedOffline":false}}');
  });

  it('and to «الوصول السريع» for an order started there', () => {
    at(['/start', '/orders/new?from=start&customerId=c1']);
    press('save-receipt');
    press('close');
    expect(where()).toBe('/start|null');
  });

  // seen-order-invoice-partial-payment-task.md, phase 3-B: «طلب جديد» on the screen after a save.
  it('«طلب جديد» after a save: the pick for another order, in place of the saved one; its way back leaves as before', () => {
    at(['/orders', '/orders/new?from=orders']);
    press('pick-c7');
    press('save-receipt');
    press('new-order');
    expect(where()).toBe('/orders/new?from=orders|{}');
    expect(screen.getByTestId('pick')).toBeTruthy();
    expect(screen.queryByTestId('form')).toBeNull();
    expect(screen.getByTestId('pick-back').textContent).toBe('orders.back_to_orders');
    press('pick-c7');
    expect(lastProps().backLabel).toBe('orders.back_to_pick'); // a new order, not the saved one
    press('cancel');
    expect(where()).toBe('/orders|null'); // out of the steps, with no saved order handed over
  });

  it('the saved order\'s way back is named by where it really goes', () => {
    at(['/customers', '/orders/new?from=customers&customerId=c1']);
    const before = lastProps().backLabel;
    press('save-receipt');
    expect(before).not.toBe('orders.back_to_orders');
    expect(lastProps().backLabel).toBe('orders.back_to_orders'); // a saved order leaves to the orders list
    press('close');
    expect(where()!.startsWith('/orders|')).toBe(true);
  });
});
