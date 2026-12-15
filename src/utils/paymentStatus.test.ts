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

// The staging trial of seen-full-live-test-2026-12-13-task.md: an order paid 50 cash and 100 by card said «نقدي» in the
// list (its own payment_method is the first way only). The list now reads the order's payments when it has them.
describe('the list\'s words, from the order\'s payments', () => {
  const cash = { method: 'cash', amount: 50 };
  const card = { method: 'network', amount: 100 };
  it('paid two ways: both, in the order first paid', () => {
    expect(orderPaymentLabel({ paymentMethod: 'cash', totalAmount: 150, paidAmount: 150, payments: [cash, card] }, t)).toBe('common.payment_methods.cash + orders.payment_network_card');
    expect(orderPaymentLabel({ paymentMethod: 'cash', totalAmount: 200, paidAmount: 150, payments: [cash, card] }, t)).toBe('common.payment_methods.partial · common.payment_methods.cash + orders.payment_network_card');
  });
  it('one way: that way, even when the order was saved «عند الاستلام»', () => {
    expect(orderPaymentLabel({ paymentMethod: 'cash_on_delivery', totalAmount: 150, paidAmount: 100, payments: [card] }, t)).toBe('common.payment_methods.partial · orders.payment_network_card');
    expect(orderPaymentLabel({ paymentMethod: 'cash', totalAmount: 100, paidAmount: 100, payments: [{ method: 'bank_transfer', amount: 100 }] }, t)).toBe('pos.bank_transfer');
  });
  it('no payments read (a job that cannot see them, an old order): as before', () => {
    expect(orderPaymentLabel({ paymentMethod: 'network', totalAmount: 100, paidAmount: 100, payments: [] }, t)).toBe('orders.payment_network_card');
    expect(orderPaymentLabel({ paymentMethod: 'cash_on_delivery', totalAmount: 100, paidAmount: 30 }, t)).toBe('common.payment_methods.partial');
  });
});

describe('the invoice\'s words', () => {
  it('part paid: «دفع جزئي · نقدي» and «Partial · Cash»', () => {
    expect(invoicePaymentLabels('cash', 100, 30, t)).toEqual({ ar: 'common.payment_methods.partial · pos.cash', en: 'Partial · Cash' });
    expect(invoicePaymentLabels('network', 100, 30, t)).toEqual({ ar: 'common.payment_methods.partial · common.payment_methods.network_printed', en: 'Partial · Card/Mada' });
  });
  // seen-split-payment-task.md (the founder, 15 December): «شبكة» prints «شبكة خارجية» on every invoice, alone too; the screens keep «شبكة».
  it('network alone prints «شبكة خارجية» (the printed key), not the till\'s button name', () => {
    expect(invoicePaymentLabels('network', 100, 100, t)).toEqual({ ar: 'common.payment_methods.network_printed', en: 'Card/Mada' });
    expect(invoicePaymentLabels('cash', 100, 100, t, [{ method: 'network', amount: 100 }]).ar).not.toBe('pos.card');
  });
  it('all paid, or an old partial: as before', () => {
    expect(invoicePaymentLabels('cash', 100, 100, t)).toEqual({ ar: 'pos.cash', en: 'Cash' });
    expect(invoicePaymentLabels('partial', 100, 30, t)).toEqual({ ar: 'pos.partial_credit', en: 'Credit/Partial' });
    expect(invoicePaymentLabels('cash_on_delivery', 100, 0, t)).toEqual({ ar: 'common.payment_methods.cash_on_delivery', en: 'Cash on Delivery' });
  });
});

// seen-full-live-test-2026-12-13-task.md, م1: order #167 was paid 50 cash then 100 by card, and its invoice said «نقدي / Cash» alone.
describe('the invoice\'s words, from the order\'s own payments', () => {
  const cash50 = { method: 'cash', amount: 50 };
  const card100 = { method: 'network', amount: 100 };
  // seen-split-payment-task.md (the founder, 15 December): the ways' names only, no amount beside them.
  it('two payments, two ways: «نقدي + شبكة خارجية» and «Cash + Card», no amounts', () => {
    expect(invoicePaymentLabels('cash', 150, 150, t, [cash50, card100])).toEqual({
      ar: 'common.payment_methods.cash + common.payment_methods.network_printed', en: 'Cash + Card' });
  });
  it('in the order first paid: network first, then cash', () => {
    expect(invoicePaymentLabels('network', 150, 150, t, [card100, cash50])).toEqual({
      ar: 'common.payment_methods.network_printed + common.payment_methods.cash', en: 'Card + Cash' });
  });
  it('the order saved «عند الاستلام» and paid later the same way twice: that way\'s name alone', () => {
    expect(invoicePaymentLabels('cash_on_delivery', 150, 150, t, [cash50, { method: 'cash', amount: 100 }])).toEqual({ ar: 'pos.cash', en: 'Cash' });
    expect(invoicePaymentLabels('cash', 150, 150, t, [{ method: 'bank_transfer', amount: 150 }])).toEqual({ ar: 'pos.bank_transfer', en: 'Bank Transfer' });
  });
  // On 80mm «دفع جزئي ·» broke the line in two; «المتبقي» above it already says something is left.
  it('two ways and something still left (50 cash + 100 network of 575): the ways alone, no «دفع جزئي ·»', () => {
    expect(invoicePaymentLabels('cash', 575, 150, t, [cash50, card100])).toEqual({
      ar: 'common.payment_methods.cash + common.payment_methods.network_printed', en: 'Cash + Card' });
  });
  it('a way whose payments net to nothing (paid back) is left out', () => {
    expect(invoicePaymentLabels('cash', 100, 100, t, [cash50, { method: 'cash', amount: -50 }, { method: 'network', amount: 100 }])).toEqual({ ar: 'common.payment_methods.network_printed', en: 'Card/Mada' });
  });
  it('no payments read: the order\'s own way, as before', () => {
    expect(invoicePaymentLabels('cash', 150, 150, t, [])).toEqual({ ar: 'pos.cash', en: 'Cash' });
    expect(invoicePaymentLabels('network', 150, 50, t, undefined)).toEqual({ ar: 'common.payment_methods.partial · common.payment_methods.network_printed', en: 'Partial · Card/Mada' });
  });
});
