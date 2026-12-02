import { describe, expect, it } from 'vitest';
import { categoryLabelMap } from './categoryLabels';

describe("an item's category name", () => {
  it("a category the shop added is named, not «أخرى»", () => {
    const m = categoryLabelMap([], [{ value: 'custom_x', label: 'إكسسوارات' }]);
    expect(m.get('custom_x')).toBe('إكسسوارات');
  });
  it("the shop's name wins over the trade's for the same key", () => {
    const m = categoryLabelMap([{ category_key: 'fabric', label_ar: 'أقمشة' }], [{ value: 'fabric', label: 'أقمشة رجالية' }]);
    expect(m.get('fabric')).toBe('أقمشة رجالية');
  });
});
