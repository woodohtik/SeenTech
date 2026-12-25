import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// seen-first-time-celebrations-task.md, phase 2: the first sale's «مبروك» once the sale reached the server.
// A sale kept offline says it when the queue sends it (outboxCelebrate.test.ts); a refused one never.
describe('usePosCheckout: the first sale', () => {
  it('asked after the failure branch, only when the sale was not queued', () => {
    const src = readFileSync('src/components/pos/usePosCheckout.ts', 'utf8');
    const failure = src.indexOf('if (saleError) {');
    const ask = src.indexOf("if (!queuedOffline) void celebrate(['first_sale', 'first_payment']);");
    const receipt = src.indexOf('const newOrder = { id: operationId };');
    expect(failure).toBeGreaterThan(0);
    expect(ask).toBeGreaterThan(failure);
    expect(receipt).toBeGreaterThan(ask);
  });
});
