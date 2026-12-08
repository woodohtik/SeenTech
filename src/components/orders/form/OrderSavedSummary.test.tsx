// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('../../PriceDisplay', () => ({ PriceDisplay: ({ amount }: { amount: number }) => <span>{Number(amount).toFixed(2)}</span> }));

import OrderSavedSummary, { type SavedOrder } from './OrderSavedSummary';

afterEach(cleanup);

const ORDER = {
  order_number: 'ORD-0042', customer_name: 'عميل الاختبار', delivery_date: '2026-12-20T00:00:00Z',
  items: [{ garmentType: 'ثوب', quantity: 2, price: 150 }], discount_amount: 0, tax_amount: 45, total_amount: 345, paid_amount: 100,
};
const show = (saved: Partial<SavedOrder> = {}, on: { print?: () => void; done?: () => void } = {}) => render(
  <OrderSavedSummary saved={{ order: ORDER, queuedOffline: false, depositSkipped: false, ...saved }} title="إيصال طلب تفصيل"
    fallbackItems={[]} isRtl onPrint={on.print ?? (() => {})} onDone={on.done ?? (() => {})} />,
);

// seen-remove-pos-mens-tailoring-task.md, phase 3.
describe('the summary after an order is saved', () => {
  it('the order\'s number, customer, pieces and money, with «طباعة الإيصال» and «تم»', () => {
    const print = vi.fn();
    const done = vi.fn();
    show({}, { print, done });
    const receipt = document.querySelector('#tailoring-order-receipt')!;
    expect(receipt.textContent).toContain('إيصال طلب تفصيل');
    expect(receipt.textContent).toContain('ORD-0042');
    expect(receipt.textContent).toContain('عميل الاختبار');
    expect(receipt.textContent).toContain('ثوب × 2');
    expect(receipt.textContent).toContain('300.00'); // the piece's line: 150 x 2
    expect(receipt.textContent).toContain('345.00'); // the total
    expect(receipt.textContent).toContain('100.00'); // paid
    expect(receipt.textContent).toContain('245.00'); // what is left
    fireEvent.click(screen.getByRole('button', { name: /orders\.receipt_print/ }));
    expect(print).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'orders.saved_done' }));
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('an order saved with no network: the same summary, with «ينرسل لما يرجع النت»', () => {
    show({ queuedOffline: true, order: { ...ORDER, order_number: undefined } });
    const line = document.querySelector('[data-order-saved-offline]')!;
    expect(line.textContent).toContain('orders.saved_offline_sends_later');
    expect(document.querySelector('#tailoring-order-receipt')!.textContent).toContain('345.00');
    expect(screen.getByRole('button', { name: /orders\.receipt_print/ })).toBeTruthy();
  });

  it('online: no such line', () => {
    show();
    expect(document.querySelector('[data-order-saved-offline]')).toBeNull();
  });

  it('a deposit left out for want of a shift is said, not hidden', () => {
    show({ depositSkipped: true });
    expect(screen.getByRole('alert').textContent).toBe('orders.deposit_needs_shift_desc');
  });

  it('the form\'s pieces stand in when the saved copy carries none', () => {
    render(<OrderSavedSummary saved={{ order: { ...ORDER, items: undefined }, queuedOffline: true, depositSkipped: false }} title="x"
      fallbackItems={[{ garmentType: 'سروال', quantity: 1, price: 80 }]} isRtl onPrint={() => {}} onDone={() => {}} />);
    expect(document.querySelector('#tailoring-order-receipt')!.textContent).toContain('سروال × 1');
  });
});
