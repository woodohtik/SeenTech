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
        <button onClick={() => p.onCustomerChange('c7')}>pick-c7</button>
        <button onClick={() => p.onCustomerChange('')}>clear-customer</button>
        <button onClick={p.onNewOrder}>new-order</button>
        <button onClick={() => p.onMeasureLine(1)}>open-line</button>
        <button onClick={() => p.onMeasureLine(null)}>close-line</button>
      </div>
    );
  }
  return { default: FormStub };
});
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
    expect(lastProps().backLabel).toBe('orders.back_to_start');
    press('close');
    expect(where()).toBe('/start|null');
  });
});

// seen-order-one-page-customer-task.md, phases 2 and 4: one page, the customer chosen on it.
describe('«طلب جديد», one page', () => {
  it('with no customer in the address: the order straight away, its customer field empty', () => {
    at(['/orders', '/orders/new?from=orders']);
    expect(screen.getByTestId('form')).toBeTruthy();
    expect(lastProps().initialCustomerId).toBeUndefined();
    expect(lastProps().backLabel).toBe('orders.back_to_orders');
  });

  it('choosing puts the customer in the address in place (replace): the history does not grow, and back leaves', () => {
    at(['/orders', '/orders/new?from=orders']);
    press('pick-c7');
    expect(where()).toBe('/orders/new?from=orders&customerId=c7|{}');
    expect(lastProps().initialCustomerId).toBe('c7');
    press('pick-c7');
    expect(mounts).toHaveBeenCalledTimes(1);
    act(() => goBack());
    expect(where()).toBe('/orders|null');
  });

  it('(×): the customer leaves the address, the same order stays loaded', () => {
    at(['/orders', '/orders/new?from=orders&customerId=c1']);
    press('clear-customer');
    expect(where()).toBe('/orders/new?from=orders|{}');
    expect(lastProps().initialCustomerId).toBeUndefined();
    press('pick-c7');
    expect(where()).toBe('/orders/new?from=orders&customerId=c7|{}');
    expect(mounts).toHaveBeenCalledTimes(1);
  });

  it('«كرر الطلب»\'s lines stay in the address\'s state when the customer is chosen', () => {
    at([{ pathname: '/orders/new', search: '?from=orders&customerId=c1', state: { lines: [{ garmentType: 'ثوب' }] } }]);
    press('pick-c7');
    expect(where()).toBe('/orders/new?from=orders&customerId=c7|{"lines":[{"garmentType":"ثوب"}]}');
  });

  it('an old address with pick=1 opens the order, its customer chosen', () => {
    at(['/orders/new?from=orders&customerId=c1&pick=1']);
    expect(screen.getByTestId('form')).toBeTruthy();
    expect(lastProps().initialCustomerId).toBe('c1');
  });

  it('«إلغاء» leaves to where the staff member came from; by a link, the page it names', () => {
    at(['/orders', '/orders/new?from=orders']);
    press('pick-c7');
    press('cancel');
    expect(where()).toBe('/orders|null');
    cleanup();
    at(['/orders/new?from=customers']);
    press('pick-c7');
    press('cancel');
    expect(where()).toBe('/customers|null');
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

  it('no customer: a piece\'s page does not open (Q3), from the form or from an address', () => {
    at(['/orders', '/orders/new?from=orders']);
    press('open-line');
    expect(where()).toBe('/orders/new?from=orders|null');
    cleanup();
    at(['/orders/new?from=orders&line=0']);
    expect(screen.getByTestId('form-line').textContent).toBe('null');
  });

  it("opened by a link on a piece's page: closing it stays on the order", () => {
    at(['/orders/new?from=orders&customerId=c1&line=0']);
    expect(screen.getByTestId('form-line').textContent).toBe('0');
    press('close-line');
    expect(where()).toBe('/orders/new?from=orders&customerId=c1|{}');
  });

  it('saved: to the orders list, which puts it first', () => {
    at(['/orders', '/orders/new?from=orders']);
    press('pick-c7');
    press('save');
    expect(where()).toBe('/orders|{"createdOrder":{"order":{"id":"o9"},"queuedOffline":true}}');
  });

  it('from the till, a saved order\'s «إغلاق» leaves to the till', () => {
    at(['/sales', '/orders/new?from=pos']);
    press('pick-c7');
    fireEvent.click(screen.getByText('save'));
    expect(where()).toBe('/sales|null');
  });

  it("from the till, the order and its receipt name the till as their way back", () => {
    at(['/sales', '/orders/new?from=pos']);
    press('pick-c7');
    expect(lastProps().backLabel).toBe('orders.back_to_pos');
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
  it('«طلب جديد» after a save: an empty order in place of the saved one; its way back leaves as before', () => {
    at(['/orders', '/orders/new?from=orders']);
    press('pick-c7');
    press('save-receipt');
    press('new-order');
    expect(where()).toBe('/orders/new?from=orders|{}');
    expect(screen.getByTestId('form')).toBeTruthy();
    expect(mounts).toHaveBeenCalledTimes(2); // a new form, empty
    expect(lastProps().initialCustomerId).toBeUndefined();
    expect(lastProps().backLabel).toBe('orders.back_to_orders');
    press('pick-c7');
    press('cancel');
    expect(where()).toBe('/orders|null'); // out, with no saved order handed over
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
