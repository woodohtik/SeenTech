import { describe, expect, it } from 'vitest';
import { applyPayment, applyPaymentResult } from './orderPaymentPatch';

// seen-live-audit-round4-2026-12-03-task.md, M6: after paying 100 of 300 the
// order's panel still read «paid 0.00, remaining 300» while the list said 200.
// The panel's order is patched with the same numbers as the list's.
describe('applyPayment', () => {
  const order = { id: 'o24', paidAmount: 0, remainingAmount: 300, totalAmount: 300 };

  it('patches the paid order with the server numbers', () => {
    expect(applyPayment(order, 'o24', 100, 200)).toEqual({ ...order, paidAmount: 100, remainingAmount: 200 });
  });

  it('leaves another order, and no order, as they are', () => {
    expect(applyPayment(order, 'o25', 100, 200)).toBe(order);
    expect(applyPayment(null, 'o24', 100, 200)).toBeNull();
  });
});

// seen-remove-pos-mens-tailoring-task.md, the founder's trial on staging
// (2026-12-08): after «تم التسليم» with the rest paid in the payment window, the
// open details window still read «paid 100, remaining 150, أخذ المقاسات» until
// the page was reloaded. The window takes the server's answer, stage included.
describe('applyPaymentResult', () => {
  const order = { id: 'o26', paidAmount: 100, remainingAmount: 150, totalAmount: 250, status: 'measuring' };

  it('the rest paid and the order finished: the money and the stage move together', () => {
    expect(applyPaymentResult(order, 'o26', { paid_amount: '250.00', remaining_amount: '0.00', completed: true }, 'delivered'))
      .toEqual({ ...order, paidAmount: 250, remainingAmount: 0, status: 'delivered' });
  });

  it('a part paid: the money moves, the stage stays', () => {
    expect(applyPaymentResult(order, 'o26', { paid_amount: 150, remaining_amount: 100, completed: false }, 'delivered'))
      .toEqual({ ...order, paidAmount: 150, remainingAmount: 100 });
    expect(applyPaymentResult(order, 'o26', { paid_amount: 250, remaining_amount: 0, completed: true }, null))
      .toEqual({ ...order, paidAmount: 250, remainingAmount: 0 });
  });

  it('leaves another order, and no order, as they are', () => {
    const result = { paid_amount: 250, remaining_amount: 0, completed: true };
    expect(applyPaymentResult(order, 'o27', result, 'delivered')).toBe(order);
    expect(applyPaymentResult(null, 'o26', result, 'delivered')).toBeNull();
  });
});
