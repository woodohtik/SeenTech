import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// seen-full-live-test-2026-12-13-task.md (the staging trial): the list's payment chip reads each order's payments.
// They come with the orders' own read (payments_order_id_fkey), so the page makes no request more (س2).
describe('the orders page reads each order\'s payments with the orders', () => {
  const src = readFileSync('src/components/Orders.tsx', 'utf8');
  it('in the same select, and onto each order', () => {
    expect(src).toContain(".select('*, payments(method, amount)')");
    expect(src).toMatch(/payments: o\.payments/);
  });
  it('in the order paid (the staging trial: «شبكة + نقدي» for an order paid cash first)', () => {
    expect(src).toContain(".order('received_at', { referencedTable: 'payments' })");
  });
});
