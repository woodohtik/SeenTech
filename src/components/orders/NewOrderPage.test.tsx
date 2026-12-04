// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';

const formProps = vi.fn();
vi.mock('../TailoringOrderForm', () => ({
  default: (p: any) => { formProps(p); return (
    <div>
      <button onClick={p.onClose}>close</button>
      <button onClick={() => { p.onCreated?.({ id: 'o9' }, { queuedOffline: true }); p.onClose(); }}>save</button>
    </div>
  ); },
}));

import NewOrderPage, { newOrderBackTo, newOrderPath, takeCreatedOrder } from './NewOrderPage';

afterEach(() => { cleanup(); formProps.mockClear(); });

function Where() {
  const l = useLocation();
  return <p data-testid="where">{l.pathname}|{JSON.stringify(l.state ?? null)}</p>;
}
const at = (entries: any[]) => render(
  <MemoryRouter initialEntries={entries} initialIndex={entries.length - 1}>
    <Routes>
      <Route path="/orders/new" element={<NewOrderPage tenantId="t1" />} />
      <Route path="*" element={<Where />} />
    </Routes>
  </MemoryRouter>,
);

// seen-order-page-no-scroll-task.md: the new order is the page /orders/new.
describe('NewOrderPage', () => {
  it('where it goes back to', () => {
    expect(newOrderBackTo('pos')).toBe('/sales');
    expect(newOrderBackTo('customers')).toBe('/customers');
    expect(newOrderBackTo('orders')).toBe('/orders');
    expect(newOrderBackTo(null)).toBe('/orders');
  });
  it('the link to it', () => {
    expect(newOrderPath('pos')).toBe('/orders/new?from=pos');
    expect(newOrderPath('customers', 'c 1')).toBe('/orders/new?from=customers&customerId=c+1');
  });
  it('passes the customer and «كرر الطلب»\'s lines to the one form; the till gets its receipt', () => {
    at([{ pathname: '/orders/new', search: '?from=pos&customerId=c1', state: { lines: [{ garmentType: 'ثوب' }] } }]);
    const p = formProps.mock.calls[0][0];
    expect([p.tenantId, p.initialCustomerId, p.initialLines, p.showReceipt]).toEqual(['t1', 'c1', [{ garmentType: 'ثوب' }], true]);
  });
  it('× opened from the orders list: back there', () => {
    at(['/orders', '/orders/new?from=orders']);
    fireEvent.click(screen.getByText('close'));
    expect(screen.getByTestId('where').textContent).toBe('/orders|null');
  });
  it('× opened by a link (nothing behind it): the page it names', () => {
    at(['/orders/new?from=customers']);
    fireEvent.click(screen.getByText('close'));
    expect(screen.getByTestId('where').textContent).toBe('/customers|null');
  });
  it('saved from the customers: to the orders list, which puts it first (offline too)', () => {
    at(['/customers', '/orders/new?from=customers']);
    fireEvent.click(screen.getByText('save'));
    expect(screen.getByTestId('where').textContent).toBe('/orders|{"createdOrder":{"order":{"id":"o9"},"queuedOffline":true}}');
  });
});

describe('the orders list after a save (takeCreatedOrder)', () => {
  const handoff = (queuedOffline: boolean) => ({ order: { id: 'o9' }, queuedOffline });
  it('already in the list it just read from the server (with its lines\' ids): left as read', () => {
    expect(takeCreatedOrder(handoff(false), [{ id: 'o9' }, { id: 'o1' }])).toBe(false);
  });
  it('saved offline, so not on the server yet: put first', () => {
    expect(takeCreatedOrder(handoff(true), [{ id: 'o1' }])).toBe(true);
  });
  it('online but not read yet: put first (the refresh then reads it)', () => {
    expect(takeCreatedOrder(handoff(false), [{ id: 'o1' }])).toBe(true);
  });
});
