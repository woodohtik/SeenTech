import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { salesByPaymentMethod } from './salesByPaymentMethod';

// seen-split-payment-task.md, phase 0 item 1 / phase 2 (e): «المبيعات حسب طريقة الدفع» put an order's whole paid amount
// under its one payment_method. An order paid part cash and part network -- or a cash deposit settled by card -- was
// counted all one way. It sums the order's payments by their own way now; an order with no payments read is as before.
const t = (k: string) => k;

describe('sales by payment method', () => {
  it('200 cash + 375 network: 200 under cash and 375 under network, not 575 one way', () => {
    const out = salesByPaymentMethod([{ paymentMethod: 'network', paidAmount: 575, payments: [{ method: 'cash', amount: 200 }, { method: 'network', amount: 375 }] }], t);
    expect(out).toEqual({ 'billing.modal_method_cash': 200, 'common.payment_methods.network': 375 });
  });

  it('a cash deposit settled later by card, and a bank transfer', () => {
    const out = salesByPaymentMethod([
      { paymentMethod: 'cash', paidAmount: 150, payments: [{ method: 'cash', amount: 50 }, { method: 'network', amount: 100 }] },
      { paymentMethod: 'cash', paidAmount: 80, payments: [{ method: 'bank_transfer', amount: 80 }] },
    ], t);
    expect(out).toEqual({ 'billing.modal_method_cash': 50, 'common.payment_methods.network': 100, 'common.payment_methods.bank_transfer': 80 });
  });

  it('no payments read (an old order, or none paid): its own way and paid amount, as before', () => {
    const out = salesByPaymentMethod([
      { paymentMethod: 'cash', paidAmount: 100 },
      { paymentMethod: 'network', paidAmount: 40, payments: [] },
      { paymentMethod: 'cash_on_delivery', paidAmount: 0 },
    ], t);
    expect(out).toEqual({ 'billing.modal_method_cash': 100, 'common.payment_methods.network': 40, 'orders.payment_on_delivery_short': 0 });
  });

  it('the report reads each order\'s payments, and the reports screen uses this sum', () => {
    expect(readFileSync('src/components/reports/useReportsData.ts', 'utf8')).toMatch(/from\('orders'\)\.select\('\*, payments\(method, amount\)'\)/);
    expect(readFileSync('src/components/Reports.tsx', 'utf8')).toContain('salesByPaymentMethod(nonCancelledOrders, t)');
  });
});
