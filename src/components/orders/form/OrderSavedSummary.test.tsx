// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('../../PriceDisplay', () => ({ PriceDisplay: ({ amount }: { amount: number }) => <span>{Number(amount).toFixed(2)}</span> }));
const fetchInvoice = vi.fn();
vi.mock('../../../services/taxInvoiceService', () => ({ fetchTaxInvoiceForOrder: (...a: unknown[]) => fetchInvoice(...a) }));
const toastError = vi.fn();
vi.mock('../../../contexts/ToastContext', () => ({ useToast: () => ({ error: toastError }) }));
const record = vi.fn();
vi.mock('./recordSkippedDeposit', () => ({ recordSkippedDeposit: (...a: unknown[]) => record(...a) }));
vi.mock('../../printing/TaxInvoiceModal', () => ({
  TaxInvoiceDocument: ({ order }: { order: { invoiceNumber: string; paidAmount: number } }) => <div data-testid="tax-invoice">{order.invoiceNumber} {order.paidAmount}</div>,
}));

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
    expect(screen.getByRole('alert').textContent).toBe('orders.invoice_wait.deposit_skipped');
  });

  it('the form\'s pieces stand in when the saved copy carries none', () => {
    render(<OrderSavedSummary saved={{ order: { ...ORDER, items: undefined }, queuedOffline: true, depositSkipped: false }} title="x"
      fallbackItems={[{ garmentType: 'سروال', quantity: 1, price: 80 }]} isRtl onPrint={() => {}} onDone={() => {}} />);
    expect(document.querySelector('#tailoring-order-receipt')!.textContent).toContain('سروال × 1');
  });
});

// seen-order-invoice-partial-payment-task.md, phase 3.
describe('after the save: the tax invoice, or the receipt and why', () => {
  const INVOICE = { invoice: { id: 'inv-1', invoiceNumber: 'INV-7', paidAmount: 30 }, tenant: { id: 't1' } };
  const taxShow = (saved: Partial<SavedOrder>, shift?: { ensure: () => Promise<'open' | 'skip' | 'cancel'>; currentShiftId: () => string | null }) => render(
    <OrderSavedSummary saved={{ order: { ...ORDER, id: 'o1', total_amount: 100, paid_amount: 30 }, queuedOffline: false, depositSkipped: false, ...saved }} title="x"
      fallbackItems={[]} isRtl onPrint={() => {}} onDone={() => {}} tenantId="t1" taxOn shift={shift} />,
  );
  afterEach(() => { fetchInvoice.mockReset(); record.mockReset(); toastError.mockReset(); });

  it('a deposit of 30: the order\'s own tax invoice shows in place of the receipt', async () => {
    fetchInvoice.mockResolvedValue(INVOICE);
    taxShow({});
    expect((await screen.findByTestId('tax-invoice')).textContent).toBe('INV-7 30');
    expect(fetchInvoice).toHaveBeenCalledWith('t1', 'o1');
    expect(document.querySelector('#tailoring-order-receipt')).toBeNull();
    expect(screen.getByRole('button', { name: 'orders.saved_done' })).toBeTruthy();
  });

  it('nothing paid: the receipt, with «الفاتورة الضريبية تطلع أول ما ينسدد أي مبلغ», and no invoice is looked for', () => {
    taxShow({ order: { ...ORDER, id: 'o1', total_amount: 100, paid_amount: 0 } });
    expect(document.querySelector('#tailoring-order-receipt')).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('orders.invoice_wait.unpaid');
    expect(fetchInvoice).not.toHaveBeenCalled();
  });

  it('a shop with no tax: the receipt as before, with no line', () => {
    render(<OrderSavedSummary saved={{ order: { ...ORDER, id: 'o1', paid_amount: 0 }, queuedOffline: false, depositSkipped: false }} title="x"
      fallbackItems={[]} isRtl onPrint={() => {}} onDone={() => {}} tenantId="t1" taxOn={false} />);
    expect(document.querySelector('[data-invoice-wait]')).toBeNull();
    expect(fetchInvoice).not.toHaveBeenCalled();
  });

  it('the deposit left out: the line and «افتح الوردية وسجّل العربون», which opens the shift, records the same 30 by network, and shows the invoice', async () => {
    const skipped = { amount: 30, method: 'network' as const, operationId: 'op-1' };
    const ensure = vi.fn().mockResolvedValue('open');
    record.mockResolvedValue({ paidAmount: 30, remainingAmount: 70 });
    fetchInvoice.mockResolvedValue(INVOICE);
    taxShow({ order: { ...ORDER, id: 'o1', total_amount: 100, paid_amount: 0 }, skipped }, { ensure, currentShiftId: () => 'shift-9' });
    expect(screen.getByRole('alert').textContent).toContain('orders.invoice_wait.deposit_skipped');
    fireEvent.click(screen.getByRole('button', { name: 'orders.invoice_wait.open_shift_record' }));
    expect((await screen.findByTestId('tax-invoice')).textContent).toBe('INV-7 30');
    expect(ensure).toHaveBeenCalledTimes(1);
    expect(record).toHaveBeenCalledWith('o1', skipped, 'shift-9', expect.any(String));
  });

  it('the shift window closed without opening: nothing is recorded, and the line stays', async () => {
    const ensure = vi.fn().mockResolvedValue('cancel');
    taxShow({ order: { ...ORDER, id: 'o1', total_amount: 100, paid_amount: 0 }, skipped: { amount: 30, method: 'cash', operationId: 'op-2' } },
      { ensure, currentShiftId: () => null });
    fireEvent.click(screen.getByRole('button', { name: 'orders.invoice_wait.open_shift_record' }));
    await waitFor(() => expect(ensure).toHaveBeenCalled());
    expect(record).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toBeTruthy();
  });

  it('the database refuses: said, and the line stays', async () => {
    record.mockRejectedValue(new Error('no'));
    taxShow({ order: { ...ORDER, id: 'o1', total_amount: 100, paid_amount: 0 }, skipped: { amount: 30, method: 'cash', operationId: 'op-3' } },
      { ensure: vi.fn().mockResolvedValue('open'), currentShiftId: () => 's' });
    fireEvent.click(screen.getByRole('button', { name: 'orders.invoice_wait.open_shift_record' }));
    await waitFor(() => expect(toastError).toHaveBeenCalled());
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.queryByTestId('tax-invoice')).toBeNull();
  });
});
