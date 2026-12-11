import { describe, expect, it } from 'vitest';
import { paginateInvoice } from './paginate';

// seen-b2b-tax-invoice-official-task.md, phase 3 item 2: pages break between
// sections and between rows, never inside one; the table's head repeats.
const base = { pageHeight: 1000, top: [150, 40, 160], thead: 40, after: [180, 40] };

describe('the A4 pages', () => {
  it('one line fits one page', () => {
    expect(paginateInvoice({ ...base, rows: [30] })).toEqual([{ top: true, rows: [0, 1], after: [0, 1] }]);
  });

  it('25 lines: two pages, the rows split whole, the totals together on the last', () => {
    const pages = paginateInvoice({ ...base, rows: Array(25).fill(30) });
    expect(pages).toHaveLength(2);
    // page 1: 350 of top + 40 of head leaves 610 for rows of 30 = 20 rows.
    expect(pages[0]).toEqual({ top: true, rows: [0, 20], after: [] });
    expect(pages[1]).toEqual({ top: false, rows: [20, 25], after: [0, 1] });
  });

  it('a section that does not fit moves whole to the next page', () => {
    const pages = paginateInvoice({ ...base, rows: Array(20).fill(30) });
    // 350 + 40 + 600 = 990: the totals (180) do not fit; they start page 2 with the bank line.
    expect(pages).toEqual([
      { top: true, rows: [0, 20], after: [] },
      { top: false, rows: [20, 20], after: [0, 1] },
    ]);
  });

  it('a row taller than a page still goes on a page of its own, never lost', () => {
    const pages = paginateInvoice({ ...base, rows: [30, 1200, 30] });
    expect(pages.flatMap((p) => Array.from({ length: p.rows[1] - p.rows[0] }, (_, i) => p.rows[0] + i))).toEqual([0, 1, 2]);
  });

  it('no sizes yet (the first render): one page', () => {
    expect(paginateInvoice({ pageHeight: 1000, top: [0, 0, 0], thead: 0, rows: [0, 0], after: [0] })).toEqual([{ top: true, rows: [0, 2], after: [0] }]);
  });
});
