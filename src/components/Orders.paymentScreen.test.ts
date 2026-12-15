import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// seen-remove-pos-mens-tailoring-task.md, the founder's trial on staging
// (2026-12-08). An order with 150 owed was handed over and paid in the payment
// window, with the shift opened from the order. The money and the stage were
// right in the database, and the screen kept the old ones until a reload:
//   - «الوردية مفتوحة · 100.00» at the head of the orders, with 250 in the drawer;
//   - the details window: «المدفوع 100، المتبقي 150، أخذ المقاسات، تسديد المتبقي».
// The screen is three files since its two windows left Orders() (seen-order-speed-number-fields-task.md, phase 2):
// the details window's payment first, then the payment window's, as they were in it.
const source = ['src/components/Orders.tsx', 'src/components/orders/OrderDetailsDrawer.tsx', 'src/components/orders/OrderPaymentModal.tsx'].map((f) => readFileSync(f, 'utf8')).join('\n');
// Both call recordOrderPayment (one way: record_order_payment; cash + network: record_order_payment_split --
// seen-split-payment-task.md, phase 2 d).
const RPC = 'await recordOrderPayment(';

/** What each payment does once the server answered: from its call to the end of its `try`. */
function afterEachPayment(): string[] {
  const out: string[] = [];
  let at = source.indexOf(RPC);
  while (at !== -1) {
    out.push(source.slice(at, source.indexOf('} catch (error)', at)));
    at = source.indexOf(RPC, at + RPC.length);
  }
  return out;
}

describe('the orders screen after a payment', () => {
  it('both payments tell the shift indicator that the drawer changed', () => {
    const payments = afterEachPayment();
    expect(payments).toHaveLength(2);
    for (const payment of payments) expect(payment).toContain('window.dispatchEvent(new Event(SHIFT_CASH_CHANGED_EVENT))');
  });

  it('the payment window gives the server answer to the lists and to the open details window', () => {
    const window = afterEachPayment()[1];
    expect(window).toContain('completeStatusKey');
    expect(window).toContain('applyPaymentResult(');
    expect(window).toContain('setOrders(');
    expect(window).toContain('setSelectedOrder(');
  });
});
