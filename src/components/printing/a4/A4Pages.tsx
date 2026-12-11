import React, { useLayoutEffect, useRef, useState } from 'react';
import { paginateInvoice, type InvoiceHeights, type InvoicePage } from './paginate';

/**
 * seen-b2b-tax-invoice-official-task.md, phases 2-3: a document on fixed A4
 * pages, the same from any screen, in print and in the PDF.
 *
 * Every part is measured once at the page's width in a hidden copy, then the
 * pages are drawn with paginateInvoice: the top on page 1, the table's rows
 * whole with its head again on each page, the parts after the table whole
 * where they fit, and a footer with «صفحة X من Y» on each. A screen narrower
 * than the page shrinks the whole page (zoom); nothing moves.
 */
export const A4_WIDTH = 794; // 210mm at 96dpi
export const A4_HEIGHT = 1123; // 297mm
export const A4_PADDING = 45; // 12mm: the print's @page margin
const FOOTER = 36;
const CONTENT_HEIGHT = A4_HEIGHT - 2 * A4_PADDING - FOOTER;
const GAP = 12;

export interface A4PagesProps {
  /** Header, meta strip, the two boxes: page 1. */
  top: React.ReactNode[];
  /** The table's head (a <tr>), repeated on every page with rows. */
  head: React.ReactNode;
  /** Each table row with what goes under it (<tr>s), kept whole. */
  rows: React.ReactNode[];
  /** After the table: the totals with the QR, the bank line, ... each kept whole. */
  after: React.ReactNode[];
  footer: (page: number, pages: number) => React.ReactNode;
  className?: string;
}

const part = (node: React.ReactNode, key: React.Key, gap: boolean, attr: Record<string, string>) => (
  <div key={key} data-pdf-block="" style={{ paddingTop: gap ? GAP : 0 }} {...attr}>{node}</div>
);

export function A4Pages({ top, head, rows, after, footer, className }: A4PagesProps) {
  const measureRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [heights, setHeights] = useState<InvoiceHeights | null>(null);
  const [scale, setScale] = useState(1);

  // Measure the parts at the page's width; again when they change size (fonts, images).
  useLayoutEffect(() => {
    const root = measureRef.current;
    if (!root) return;
    const read = () => {
      const h = (sel: string) => Array.from(root.querySelectorAll<HTMLElement>(sel)).map((el) => el.offsetHeight);
      const next: InvoiceHeights = {
        pageHeight: CONTENT_HEIGHT,
        top: h('[data-m-top]'),
        thead: (root.querySelector<HTMLElement>('thead')?.offsetHeight ?? 0) + GAP,
        rows: h('tbody[data-m-row]'),
        after: h('[data-m-after]'),
      };
      setHeights((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    };
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(read);
    ro.observe(root);
    return () => ro.disconnect();
  });

  // A narrower screen shrinks the page whole.
  useLayoutEffect(() => {
    const box = boxRef.current?.parentElement;
    if (!box || typeof ResizeObserver === 'undefined') return;
    const fit = () => setScale(Math.min(1, (box.clientWidth || A4_WIDTH) / A4_WIDTH));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(box);
    return () => ro.disconnect();
  }, []);

  const pages: InvoicePage[] = paginateInvoice(heights ?? { pageHeight: CONTENT_HEIGHT, top: top.map(() => 0), thead: 0, rows: rows.map(() => 0), after: after.map(() => 0) });

  return (
    <div className={className} ref={boxRef}>
      <style>{A4_CSS}</style>
      <div data-a4-scale="" style={{ zoom: scale }}>
        {pages.map((p, pi) => (
          <section key={pi} data-a4-page="" className="a4-page" aria-label={`${pi + 1} / ${pages.length}`}>
            {p.top && top.map((node, i) => part(node, `t${i}`, i > 0, {}))}
            {p.rows[1] > p.rows[0] && (
              <div data-pdf-block="" style={{ paddingTop: p.top ? GAP : 0 }}>
                <table className="a4-table">
                  <thead>{head}</thead>
                  {rows.slice(p.rows[0], p.rows[1]).map((row, i) => <tbody key={p.rows[0] + i} data-pdf-block="">{row}</tbody>)}
                </table>
              </div>
            )}
            {p.after.map((ai, i) => part(after[ai], `a${ai}`, p.top || p.rows[1] > p.rows[0] || i > 0, {}))}
            <footer className="a4-foot">{footer(pi + 1, pages.length)}</footer>
          </section>
        ))}
      </div>

      {/* The parts, measured at the page's width, never seen or printed. */}
      <div ref={measureRef} aria-hidden="true" className="a4-measure" style={{ width: A4_WIDTH - 2 * A4_PADDING }}>
        {top.map((node, i) => part(node, `mt${i}`, i > 0, { 'data-m-top': '' }))}
        <table className="a4-table">
          <thead>{head}</thead>
          {rows.map((row, i) => <tbody key={i} data-m-row="">{row}</tbody>)}
        </table>
        {after.map((node, i) => part(node, `ma${i}`, true, { 'data-m-after': '' }))}
      </div>
    </div>
  );
}

/*
 * The page on screen (794x1123 with a 12mm padding) and on paper (the print's
 * @page carries the 12mm, printManager.ts): the same content box either way,
 * 186mm by 273mm, so a page breaks in the same place.
 */
const A4_CSS = `
.a4-page{position:relative;width:${A4_WIDTH}px;min-height:${A4_HEIGHT}px;padding:${A4_PADDING}px;margin:0 auto 16px;background:#fff;color:#0f172a;box-shadow:0 2px 14px rgba(15,23,42,.14);box-sizing:border-box;direction:rtl;text-align:right}
.a4-page:last-child{margin-bottom:0}
.a4-foot{position:absolute;left:${A4_PADDING}px;right:${A4_PADDING}px;bottom:${A4_PADDING - 20}px;height:${FOOTER - 8}px}
.a4-table{width:100%;border-collapse:collapse}
.a4-table thead{display:table-header-group}
.a4-table tr,.a4-table tbody,[data-pdf-block]{break-inside:avoid;page-break-inside:avoid}
.a4-measure{position:absolute;left:-100000px;top:0;visibility:hidden;pointer-events:none}
@media print{
  @page{size:A4;margin:12mm}
  [data-a4-scale]{zoom:1!important}
  .a4-measure{display:none!important}
  .a4-page{width:100%!important;max-width:100%!important;height:273mm!important;min-height:0!important;padding:0!important;margin:0!important;box-shadow:none!important;break-after:page;page-break-after:always;overflow:hidden}
  .a4-page:last-child{break-after:auto;page-break-after:auto}
  .a4-foot{left:0!important;right:0!important;bottom:0!important}
}
`;
