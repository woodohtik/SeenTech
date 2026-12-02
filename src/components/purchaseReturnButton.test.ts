import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// seen-live-audit-round2-2026-12-02-task.md, T6: «أمر إرجاع بضاعة» was red -- the
// colour of deleting -- for an ordinary action.
describe('the purchase return buttons', () => {
  it('are secondary buttons, not red', () => {
    const src = readFileSync('src/components/PurchaseOrders.tsx', 'utf8');
    for (const marker of ["procurement.create_return_order", 'handleStartReturnFromOrder(selectedOrder);']) {
      const i = src.indexOf(marker);
      expect(i, marker).toBeGreaterThan(-1);
      const around = src.slice(Math.max(0, i - 700), i + 500);
      expect(around, marker).not.toContain('bg-danger text-white');
      expect(around, marker).toContain('bg-surface text-content border border-border h-11');
    }
  });
});
