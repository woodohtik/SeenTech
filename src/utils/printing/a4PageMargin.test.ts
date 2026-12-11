// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { pageGeometry, withA4PageMargin } from './paperGeometry';

// seen-b2b-tax-invoice-official-task.md, phase 3 item 3: the print of A4 pages has the 12mm they were laid out for.
const doc = (html: string) => { const el = document.createElement('div'); el.innerHTML = html; return el; };

describe('the print margin of A4 pages', () => {
  it('A4 pages on A4 paper: 12mm, the content 186mm wide', () => {
    const options = withA4PageMargin(doc('<section data-a4-page></section>'), { paperSize: 'A4' as const });
    expect(options.pageMarginMm).toBe(12);
    expect(pageGeometry('A4', options.pageMarginMm).contentMm).toBe(186);
  });

  it('anything else is printed as before', () => {
    expect(withA4PageMargin(doc('<div></div>'), { paperSize: 'A4' as const }).pageMarginMm).toBeUndefined();
    expect(withA4PageMargin(doc('<section data-a4-page></section>'), { paperSize: '80mm' as const }).pageMarginMm).toBeUndefined();
    expect(withA4PageMargin(doc('<section data-a4-page></section>'), { paperSize: 'A4' as const, pageMarginMm: 0 }).pageMarginMm).toBe(0);
  });
});
