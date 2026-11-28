import { describe, expect, it } from 'vitest';
import { LABEL_SIZES, labelPrintDocument, labelSizeMm, labelsFor, normalizeLabelSize } from './labels';

// seen-open-verticals-task.md, wave 1 (fabric stores item 5): labels for the
// rolls -- name, colour, price per metre, barcode -- 50x30 mm by default.
describe('label sizes', () => {
  it('50x30 is the default, and an unknown size falls back to it', () => {
    expect(LABEL_SIZES[0]).toBe('50x30');
    expect(normalizeLabelSize('99x99')).toBe('50x30');
    expect(normalizeLabelSize('40x25')).toBe('40x25');
  });
  it('the size in millimetres', () => expect(labelSizeMm('60x40')).toEqual({ w: 60, h: 40 }));
});

describe('labelsFor', () => {
  const item = { id: 'i1', name: 'كتان', pricePerUnit: 30, barcode: '2000000000017' };
  it('the product alone: its own barcode and price', () => {
    expect(labelsFor(item, [], { base: 2 })).toEqual([
      { key: 'i1', name: 'كتان', variant: '', price: 30, barcode: '2000000000017' },
      { key: 'i1', name: 'كتان', variant: '', price: 30, barcode: '2000000000017' },
    ]);
  });
  it("a colour: its barcode and its own price; one label each, as many as asked", () => {
    const v = { id: 'v1', name: 'أزرق', barcode: '2000000000024', priceAdjustment: 0, priceOverride: 35 } as any;
    expect(labelsFor(item, [v], { v1: 1 })).toEqual([{ key: 'v1', name: 'كتان', variant: 'أزرق', price: 35, barcode: '2000000000024' }]);
  });
  it('none asked: no labels; never more than 200 in one go', () => {
    expect(labelsFor(item, [], {})).toEqual([]);
    expect(labelsFor(item, [], { base: 5000 })).toHaveLength(200);
  });
});

describe('labelPrintDocument', () => {
  it('one page per label, at the label size, with nothing from the page around it', () => {
    const doc = labelPrintDocument('<div class="seen-label">A</div>', '50x30', 'rtl');
    expect(doc).toContain('@page { size: 50mm 30mm; margin: 0; }');
    expect(doc).toContain('dir="rtl"');
    expect(doc).toContain('break-after: page');
    expect(doc).not.toContain('<script');
  });
});
