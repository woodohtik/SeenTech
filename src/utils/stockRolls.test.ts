import { describe, expect, it } from 'vitest';
import { rollLabels } from './stockRolls';

// seen-open-verticals-task.md, wave 1 (fabric stores item 5): a label per
// roll -- its own barcode, its colour and what is left of it.
describe('rollLabels', () => {
  const rolls = [
    { id: 'r1', barcode: '2000000000017', variantId: null, original: 50, remaining: 47, receivedAt: '2026-11-01' },
    { id: 'r2', barcode: '2000000000024', variantId: 'v1', original: 50, remaining: 50, receivedAt: '2026-11-02' },
  ];
  it("each roll's barcode, colour and length; the colour's price", () => {
    const out = rollLabels('كتان', rolls, (id) => (id === 'v1' ? 'أزرق' : ''), (id) => (id === 'v1' ? 35 : 30), 'م');
    expect(out).toEqual([
      { key: 'r1', name: 'كتان', variant: '47 م', price: 30, barcode: '2000000000017' },
      { key: 'r2', name: 'كتان', variant: 'أزرق · 50 م', price: 35, barcode: '2000000000024' },
    ]);
  });
});
