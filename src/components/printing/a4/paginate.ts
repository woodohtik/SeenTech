/**
 * seen-b2b-tax-invoice-official-task.md, phase 3 item 2: the invoice's A4 pages,
 * from the measured height of each part. The top (header, meta, the two boxes)
 * opens page 1; the table's rows follow, each whole, the table's head again at
 * the top of every page it continues on; the parts after the table (totals
 * with the QR, the bank line) each go whole where they fit. The screen, the
 * print and the PDF all draw these same pages.
 */
export interface InvoicePage {
  /** This page opens with the header, meta and the two boxes (page 1). */
  top: boolean;
  /** Rows [start, end) of the table on this page; start === end: none. */
  rows: [number, number];
  /** The parts after the table on this page, by index. */
  after: number[];
}

export interface InvoiceHeights {
  /** The page's height for content, between its padding and above its footer. */
  pageHeight: number;
  /** Each top part, with its gap. */
  top: number[];
  /** The table head, with the table's gap. */
  thead: number;
  rows: number[];
  /** Each part after the table, with its gap. */
  after: number[];
}

export function paginateInvoice({ pageHeight, top, thead, rows, after }: InvoiceHeights): InvoicePage[] {
  const pages: InvoicePage[] = [];
  let page: InvoicePage = { top: true, rows: [0, 0], after: [] };
  let used = top.reduce((s, h) => s + h, 0);
  const newPage = (rowStart: number) => {
    pages.push(page);
    page = { top: false, rows: [rowStart, rowStart], after: [] };
    used = 0;
  };

  rows.forEach((h, i) => {
    const head = page.rows[1] === page.rows[0] ? thead : 0;
    // A row that does not fit starts a new page -- unless the page has nothing yet, so a giant row is never lost.
    if (used + head + h > pageHeight && (used > 0 || page.rows[1] > page.rows[0])) newPage(i);
    used += (page.rows[1] === page.rows[0] ? thead : 0) + h;
    page.rows[1] = i + 1;
  });

  const rowsEnd = rows.length;
  after.forEach((h, i) => {
    if (used + h > pageHeight && used > 0) newPage(rowsEnd);
    used += h;
    page.after.push(i);
  });

  pages.push(page);
  return pages;
}
