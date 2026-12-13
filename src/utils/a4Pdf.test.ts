import { describe, expect, it } from 'vitest';
import { A4_PDF_IMAGE, pageImageBox } from './a4Pdf';

// seen-b2b-tax-invoice-official-task.md, phase 3 item 2: one A4 page drawn per PDF page, in JPEG.
describe('a page on a PDF page', () => {
  it('JPEG at 0.9, twice the pixels', () => {
    expect(A4_PDF_IMAGE).toMatchObject({ quality: 0.9, pixelRatio: 2 });
  });

  it('an A4 page (794x1123) fills the sheet', () => {
    const box = pageImageBox(794, 1123);
    expect(box.x).toBe(0);
    expect(box.y).toBe(0);
    expect(box.w).toBe(210);
    expect(box.h).toBeCloseTo(297, 0);
  });

  it('a page taller than A4 (one giant row) shrinks to the sheet, centred, never cut', () => {
    const box = pageImageBox(794, 2246);
    expect(box.h).toBe(297);
    expect(box.w).toBeCloseTo(105, 0);
    expect(box.x).toBeCloseTo((210 - box.w) / 2, 5);
  });
});
