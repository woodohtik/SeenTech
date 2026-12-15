import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * seen-remove-pos-mens-tailoring-task.md, phase 2 items 3 and 4: every place in
 * the orders' world that takes or gives back money asks the shift gate first
 * (shift/useShiftGate), so a person with no open shift gets «افتح الوردية»
 * there, instead of the database's refusal and a trip to the selling screen.
 * The selling screen itself (POS.tsx) is left as it is: it cannot be reached
 * without a shift.
 */
const read = (file: string) => readFileSync(file, 'utf8');

/** The source from the start of the function that holds each `needle` up to the needle. */
function handlersBefore(source: string, needle: string): string[] {
  const out: string[] = [];
  let at = source.indexOf(needle);
  while (at !== -1) {
    const start = Math.max(source.lastIndexOf('= async (', at), source.lastIndexOf('async function ', at));
    out.push(source.slice(start, at));
    at = source.indexOf(needle, at + needle.length);
  }
  return out;
}

describe('the shift is asked for where the money is taken', () => {
  it('both payments of the orders screen (the quick one and the payment window)', () => {
    // seen-order-speed-number-fields-task.md, phase 2: the order's drawer and the payment window
    // left Orders.tsx for their own files; the gate's window stays on the screen.
    const handlers = ['src/components/orders/OrderDetailsDrawer.tsx', 'src/components/orders/OrderPaymentModal.tsx']
      // Both call recordOrderPayment (one way or cash + network, seen-split-payment-task.md, phase 2 d).
      .flatMap((file) => handlersBefore(read(file), 'await recordOrderPayment('));
    expect(handlers).toHaveLength(2);
    for (const handler of handlers) expect(handler).toContain('shiftGate.ensure()');
    expect(read('src/components/Orders.tsx')).toContain('{shiftGate.window}');
  });

  it('a payment from the customer\'s statement', () => {
    const source = read('src/components/customers/CustomerStatementModal.tsx');
    const handlers = handlersBefore(source, 'await recordOrderPayment(');
    expect(handlers).toHaveLength(1);
    expect(handlers[0]).toContain('shiftGate.ensure()');
    expect(source).toContain('{shiftGate.window}');
  });

  it('a return', () => {
    const source = read('src/components/SalesReturns.tsx');
    const handlers = handlersBefore(source, "'process_sales_return'");
    expect(handlers.length).toBeGreaterThan(0);
    for (const handler of handlers) expect(handler).toContain('shiftGate.ensure()');
    expect(source).toContain('{shiftGate.window}');
  });

  it('a new order\'s deposit', () => {
    const source = read('src/components/TailoringOrderForm.tsx');
    const before = source.slice(source.indexOf('const onSubmit = async'), source.indexOf('await createTailoringOrder('));
    expect(before).toContain('depositAfterGate(shiftGate');
    expect(source).toContain('{shiftGate.window}');
  });
});
