import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// seen-live-audit-round2-2026-12-02-task.md, M7: after a cash return of 60 the
// shift bar still showed «صندوق الكاش: 60.00» until the page was reloaded.
describe('a return tells the shift bar its cash changed', () => {
  it('the same event as a deposit on a tailoring order, right after the return succeeds', () => {
    const src = readFileSync('src/components/SalesReturns.tsx', 'utf8');
    const after = src.slice(src.indexOf("rpc('process_sales_return'"));
    expect(after.slice(0, after.indexOf('setOrder(null)'))).toContain('window.dispatchEvent(new Event(SHIFT_CASH_CHANGED_EVENT))');
  });
});
