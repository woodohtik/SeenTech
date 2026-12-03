import { describe, expect, it } from 'vitest';
import { applyPayment } from './orderPaymentPatch';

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
