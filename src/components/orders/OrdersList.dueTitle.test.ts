import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The order's remaining-balance badge was read out as «كل مديونية العميل:
// [object Object]» (found on production, 2 Dec 2026): its title is text, and
// money() returns a drawn amount, not text.
describe("the due badge's title", () => {
  it('is built from the plain formatted amount, never from money()', () => {
    const src = readFileSync('src/components/orders/OrdersList.tsx', 'utf8');
    expect(src).not.toMatch(/order_due_badge_title', \{ total: money\(/);
    expect(src.split("t('orders.order_due_badge_title', { total: `${formatCurrency(totalUnpaid)} ${getCurrencySymbol()}` })").length - 1).toBe(2);
  });
});
