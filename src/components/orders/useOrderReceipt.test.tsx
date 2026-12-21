// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('motion/react', () => ({
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useIsPresent: () => true,
  motion: { div: ({ children, initial: _i, animate: _a, exit: _e, ...rest }: any) => <div {...rest}>{children}</div> },
}));

import { useOrderReceipt } from './useOrderReceipt';
import type { Order } from '../../types';

afterEach(cleanup);

const t = ((k: string) => k) as any;
const i18n = { language: 'ar' } as any;
const money = (n: number | null | undefined) => <span>{Number(n).toFixed(2)}</span>;
const order = (o: Partial<Order>) => ({ id: 'x', customerName: 'x', totalAmount: 100, paidAmount: 0, remainingAmount: 100, ...o }) as Order;

let show: (o: Order | null) => void = () => {};
function Screen({ taxOn = true }: { taxOn?: boolean }) {
  const { showReceipt, receipt } = useOrderReceipt({ i18n, t, money, toastError: () => {}, taxOn });
  show = showReceipt;
  return <>{receipt}</>;
}

// seen-order-invoice-partial-payment-task.md, phase 3: «الفاتورة» for an order with no tax invoice opens its receipt and why.
describe('the orders list\'s receipt for an order with no tax invoice', () => {
  it('nothing paid: the receipt with «الفاتورة الضريبية تطلع أول ما ينسدد أي مبلغ»', () => {
    render(<Screen />);
    act(() => show(order({ id: 'a', customerName: 'عميل أ' })));
    expect(screen.getByRole('status').textContent).toBe('orders.invoice_wait.unpaid');
    expect(document.body.textContent).toContain('عميل أ');
  });

  it('one order, then another: only the second one\'s name and money, nothing left of the first', () => {
    render(<Screen />);
    act(() => show(order({ id: 'old', customerName: 'عميل قديم', totalAmount: 870, paidAmount: 870, remainingAmount: 0 })));
    expect(document.body.textContent).toContain('عميل قديم');
    fireEvent.click(screen.getAllByRole('button', { name: 'common.close' })[0]);
    expect(document.body.textContent).not.toContain('عميل قديم');
    act(() => show(order({ id: 'new', customerName: 'عميل جديد', totalAmount: 100, paidAmount: 0 })));
    expect(document.body.textContent).toContain('عميل جديد');
    expect(document.body.textContent).not.toContain('عميل قديم');
    expect(document.body.textContent).not.toContain('870.00');
    expect(document.querySelector('[id^="order-summary-fallback-"]')!.id).toBe('order-summary-fallback-new');
  });

  it('pressing straight from one order to another shows the second', () => {
    render(<Screen />);
    act(() => show(order({ id: 'a', customerName: 'عميل أ', paidAmount: 30 })));
    act(() => show(order({ id: 'b', customerName: 'عميل ب' })));
    expect(document.body.textContent).toContain('عميل ب');
    expect(document.body.textContent).not.toContain('عميل أ');
    expect(screen.getByRole('status').textContent).toBe('orders.invoice_wait.unpaid');
  });

  it('paid in part and still no invoice: it comes with the next payment or the delivery', () => {
    render(<Screen />);
    act(() => show(order({ id: 'p', paidAmount: 30, remainingAmount: 70 })));
    expect(screen.getByRole('status').textContent).toBe('orders.invoice_wait.paid_no_invoice');
  });

  it('a shop with no tax: the receipt with no line about a tax invoice', () => {
    render(<Screen taxOn={false} />);
    act(() => show(order({ id: 'n', customerName: 'عميل' })));
    expect(document.body.textContent).toContain('عميل');
    expect(document.querySelector('[data-invoice-wait]')).toBeNull();
  });
});
