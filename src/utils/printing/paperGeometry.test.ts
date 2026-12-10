import { describe, expect, it } from 'vitest';
import { DOT_WIDTH, MM_TO_PX, getPaperGeometry, isThermal, layoutPxFor } from '../printManager';

// seen-split-large-files-task.md, wave D: the paper's measurements, pinned
// before they move to utils/printing/paperGeometry.ts. Imported through
// printManager.ts, which keeps exporting them after the move.

describe('paper geometry', () => {
  it('each paper: page size, margin, content width, padding', () => {
    expect(getPaperGeometry('80mm')).toEqual({ pageSize: '80mm auto', marginMm: 0.5, contentMm: 79, rootPadding: '0.5mm 0.8mm', thermal: true });
    expect(getPaperGeometry('58mm')).toEqual({ pageSize: '58mm auto', marginMm: 0.5, contentMm: 57, rootPadding: '0.5mm 0.6mm', thermal: true });
    expect(getPaperGeometry('A4')).toEqual({ pageSize: 'A4', marginMm: 6, contentMm: 198, rootPadding: '4mm 6mm', thermal: false });
    expect(getPaperGeometry('A5')).toEqual({ pageSize: 'A5', marginMm: 5, contentMm: 138, rootPadding: '3mm 5mm', thermal: false });
  });

  it('an unknown size falls back to 80mm', () => {
    expect(getPaperGeometry('letter' as any)).toEqual(getPaperGeometry('80mm'));
  });

  it('the layout width in CSS pixels: the content width at 96/25.4 px per mm, rounded', () => {
    expect(MM_TO_PX).toBeCloseTo(3.7795, 4);
    expect(layoutPxFor(getPaperGeometry('80mm'))).toBe(299);
    expect(layoutPxFor(getPaperGeometry('58mm'))).toBe(215);
    expect(layoutPxFor(getPaperGeometry('A4'))).toBe(748);
    expect(layoutPxFor(getPaperGeometry('A5'))).toBe(522);
  });

  it('thermal is 58mm and 80mm only', () => {
    expect(isThermal('58mm')).toBe(true);
    expect(isThermal('80mm')).toBe(true);
    expect(isThermal('A4')).toBe(false);
    expect(isThermal('A5')).toBe(false);
  });

  it('the printer dots across each paper', () => {
    expect(DOT_WIDTH).toEqual({ '58mm': 384, '80mm': 576, A4: 1240, A5: 874 });
  });
});

// seen-order-sheet-untaxed-invoice-task.md, phase 1 item 4: the measurement
// sheet's pictures carry their own margin, so its print asks for none.
describe('a page with its own margin', () => {
  it('A4 with no print margin: the whole width, no padding', async () => {
    const { pageGeometry } = await import('./paperGeometry');
    expect(pageGeometry('A4', 0)).toEqual({ pageSize: 'A4', marginMm: 0, contentMm: 210, rootPadding: '0', thermal: false });
    expect(pageGeometry('A5', 2)).toMatchObject({ marginMm: 2, contentMm: 144, rootPadding: '0' });
  });
  it('no margin given, or a receipt roll: the paper as it was', async () => {
    const { pageGeometry } = await import('./paperGeometry');
    expect(pageGeometry('A4')).toEqual(getPaperGeometry('A4'));
    expect(pageGeometry('80mm', 0)).toEqual(getPaperGeometry('80mm'));
  });
});
