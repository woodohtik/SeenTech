import { describe, expect, it } from 'vitest';
import { invoicePaymentLabels, orderPaymentLabel, payState, sentPaymentMethod } from './paymentStatus';

// seen-order-invoice-partial-payment-task.md, Q2: the state follows what is paid; the staff choose only what it was paid with.
const t = (k: string) => k;

describe('the state, from what is paid', () => {
  it('0 of 100: «عند الاستلام»; 30: «دفع جزئي»; 100 (or more): «مدفوع»', () => {
    expect(payState(100, 0)).toBe('unpaid');
    expect(payState(100, 30)).toBe('partial');
    expect(payState(100, 100)).toBe('paid');
    expect(payState(100, 120)).toBe('paid');
  });
  it('a discount that brings the total down to what is paid makes it paid', () => {
    expect(payState(100 - 70, 30)).toBe('paid');
  });
});

describe('what a new order sends', () => {
  it('what the money was paid with, or cash_on_delivery when nothing was paid -- never partial', () => {
    expect(sentPaymentMethod(30, 'cash')).toBe('cash');
    expect(sentPaymentMethod(30, 'network')).toBe('network');
    expect(sentPaymentMethod(0, 'network')).toBe('cash_on_delivery');
    expect(sentPaymentMethod(30, 'partial')).toBe('cash');
    expect(sentPaymentMethod(30, undefined)).toBe('cash');
    for (const paid of [0, 30, 100]) for (const m of ['cash', 'network', 'partial', 'cash_on_delivery', undefined]) {
      expect(sentPaymentMethod(paid, m)).not.toBe('partial');
    }
  });
});

describe('the list\'s words', () => {
  it('part paid: «دفع جزئي · نقدي»; nothing paid: «عند الاستلام»; all paid: the way it was paid', () => {
    expect(orderPaymentLabel({ paymentMethod: 'cash', totalAmount: 100, paidAmount: 30 }, t)).toBe('common.payment_methods.partial · common.payment_methods.cash');
    expect(orderPaymentLabel({ paymentMethod: 'network', totalAmount: 100, paidAmount: 30 }, t)).toBe('common.payment_methods.partial · orders.payment_network_card');
    expect(orderPaymentLabel({ paymentMethod: 'cash', totalAmount: 100, paidAmount: 0 }, t)).toBe('common.payment_methods.cash_on_delivery');
    expect(orderPaymentLabel({ paymentMethod: 'cash', totalAmount: 100, paidAmount: 0 }, t, true)).toBe('orders.payment_on_delivery_short');
    expect(orderPaymentLabel({ paymentMethod: 'network', totalAmount: 100, paidAmount: 100 }, t)).toBe('orders.payment_network_card');
  });
  it('an order saved «عند الاستلام» and paid in part later: «دفع جزئي» alone, as its payments say what they were paid with', () => {
    expect(orderPaymentLabel({ paymentMethod: 'cash_on_delivery', totalAmount: 100, paidAmount: 30 }, t)).toBe('common.payment_methods.partial');
    expect(orderPaymentLabel({ paymentMethod: 'cash_on_delivery', totalAmount: 100, paidAmount: 100 }, t)).toBe('common.payment_methods.cash_on_delivery');
    expect(invoicePaymentLabels('cash_on_delivery', 100, 30, t)).toEqual({ ar: 'common.payment_methods.partial', en: 'Partial' });
  });
  it('an old order saved as partial reads as it did', () => {
    expect(orderPaymentLabel({ paymentMethod: 'partial', totalAmount: 100, paidAmount: 30 }, t)).toBe('orders.payment_deferred_partial');
    expect(orderPaymentLabel({ paymentMethod: 'partial', totalAmount: 100, paidAmount: 30 }, t, true)).toBe('orders.payment_deferred_partial_short');
  });
});

describe('the invoice\'s words', () => {
  it('part paid: «دفع جزئي · نقدي» and «Partial · Cash»', () => {
    expect(invoicePaymentLabels('cash', 100, 30, t)).toEqual({ ar: 'common.payment_methods.partial · pos.cash', en: 'Partial · Cash' });
    expect(invoicePaymentLabels('network', 100, 30, t)).toEqual({ ar: 'common.payment_methods.partial · pos.card', en: 'Partial · Card/Mada' });
  });
  it('all paid, or an old partial: as before', () => {
    expect(invoicePaymentLabels('cash', 100, 100, t)).toEqual({ ar: 'pos.cash', en: 'Cash' });
    expect(invoicePaymentLabels('partial', 100, 30, t)).toEqual({ ar: 'pos.partial_credit', en: 'Credit/Partial' });
    expect(invoicePaymentLabels('cash_on_delivery', 100, 0, t)).toEqual({ ar: 'common.payment_methods.cash_on_delivery', en: 'Cash on Delivery' });
  });
});
