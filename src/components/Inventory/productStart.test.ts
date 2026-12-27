import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { productStartFor } from './productStart';

// seen-ready-made-vertical-task.md, phase 2 item 2: a ready-made shop's new product starts on its size and colour,
// with no fabric, metre or yard in sight.
const readyMade = [
  { category_key: 'thobes', measure_kind: 'count' },
  { category_key: 'abayas', measure_kind: 'count' },
];

describe('how a new product starts', () => {
  it('a ready-made shop: no «قماش أو قطعة», a piece in its first category, the size and colour first', () => {
    expect(productStartFor({ sells_by_length: false }, readyMade)).toEqual({
      kindChoice: false, mode: 'advanced', attributes: ['size', 'color'], form: { category: 'thobes', unit: 'piece', conversionRate: 1 },
    });
  });

  it('a shop that sells by the metre: as before', () => {
    expect(productStartFor({ sells_by_length: true }, [{ category_key: 'linen', measure_kind: 'length' }]))
      .toEqual({ kindChoice: true, mode: 'simple', attributes: [], form: {} });
  });

  it('no categories yet: the standard ready-made one', () => {
    expect(productStartFor({ sells_by_length: false }, []).form.category).toBe('ready_made');
  });

  it('the add screen and the attribute builder use it', () => {
    const modal = readFileSync('src/components/Inventory/AddItemModal.tsx', 'utf8');
    expect(modal).toContain('productStartFor(');
    expect(modal).toMatch(/start\.kindChoice && <ProductKindChoice/);
    expect(modal).toContain('startAttributes=');
    expect(readFileSync('src/components/Inventory/VariantAttributeBuilder.tsx', 'utf8')).toContain('startAttributes');
  });
});
