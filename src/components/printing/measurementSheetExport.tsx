import React from 'react';
import { supabase } from '../../lib/supabase/client';
import { getOrderImageUrls } from '../../lib/orderImages';
import {
  buildMeasurementSheet, sheetFileName, lookup, type MeasurementSheetData, type MeasurementSheetInput,
} from './measurementSheetData';

/**
 * «ورقة المقاسات» to PDF or to the printer (seen-measurement-templates-task.md,
 * phase 6). The sheet is rendered off screen and each A4 page captured as an
 * image (html-to-image), so Arabic stays joined and right to left in any
 * PDF viewer and on any printer; the PDF is jsPDF, the print the shared A4
 * print document. html-to-image, jsPDF, react-dom/client and the second
 * language's file load on the click only (none in the first bundle).
 *
 * seen-order-sheet-untaxed-invoice-task.md: every page exactly one A4 sheet
 * (measured, spread without cutting anything, then captured) -- in the PDF
 * one image a sheet, on paper one image a sheet with no margin of the print
 * document's own and no empty sheet at the end. An order with several pieces
 * gets a sheet per piece, one after another; identical pieces share one.
 */
type Dict = Record<string, unknown>;

/** One piece of an order: its measurements and options, its name, its extras and embroidery, its additions' photos (paths). */
export interface SheetPieceInput { values: object | null | undefined; name: string; extras?: readonly string[]; photos?: readonly string[] }

export interface SheetExportInput extends Omit<MeasurementSheetInput, 'dicts' | 'shopName' | 'logoUrl' | 'date' | 'piece' | 'extras'> {
  mode: 'pdf' | 'print';
  tenantId: string;
  /** An order's pieces (question 5); without it the sheet is for `values`. */
  pieces?: readonly SheetPieceInput[];
}

export interface SheetExportDeps {
  loadDicts: (secondLang: 'en' | 'ur') => Promise<{ ar: Dict; second: Dict }>;
  loadShop: (tenantId: string) => Promise<{ name: string; logoUrl: string | null }>;
  /** One sheet's pages as PNG data links, each exactly A4 with its own `margin` (45 px, 12 mm). */
  renderPages: (data: MeasurementSheetData, margin: number) => Promise<string[]>;
  savePdf: (pages: string[], fileName: string) => Promise<void>;
  print: (html: string, title: string) => Promise<void>;
  /** Links for the pieces' photos (the order's private folder); one that fails is left out. */
  photoLinks?: (paths: string[]) => Promise<Record<string, string>>;
}

/** The page's own margin, on paper and in the PDF alike. */
export const SHEET_EXPORT_MARGIN = 45;

async function loadDicts(secondLang: 'en' | 'ur') {
  const [ar, second] = await Promise.all([
    import('../../i18n/locales/ar.json'),
    secondLang === 'ur' ? import('../../i18n/locales/ur.json') : import('../../i18n/locales/en.json'),
  ]);
  return { ar: ar.default as Dict, second: second.default as Dict };
}

async function loadShop(tenantId: string) {
  const { data } = await supabase.from('tenants').select('name, logo_url').eq('id', tenantId).maybeSingle();
  const row = data as { name?: string | null; logo_url?: string | null } | null;
  return { name: row?.name || '', logoUrl: row?.logo_url || null };
}

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));

async function settle(host: HTMLElement) {
  await nextFrame();
  await (document as Document & { fonts?: { ready: Promise<unknown> } }).fonts?.ready;
  await Promise.all(Array.from(host.querySelectorAll('img')).map((img) => (img.complete ? null
    : new Promise((r) => { img.addEventListener('load', r, { once: true }); img.addEventListener('error', r, { once: true }); }))));
  await nextFrame();
}

async function renderPages(data: MeasurementSheetData, margin: number): Promise<string[]> {
  const [{ createRoot }, { flushSync }, { toPng }, { default: MeasurementSheet, SHEET_PAGE_WIDTH, SHEET_PAGE_HEIGHT }, layout, { logError }] = await Promise.all([
    import('react-dom/client'), import('react-dom'), import('html-to-image'), import('./MeasurementSheet'), import('./measurementSheetLayout'),
    import('../../lib/logger'),
  ]);
  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = `position:fixed;left:-20000px;top:0;width:${SHEET_PAGE_WIDTH}px;background:#fff;z-index:-1;pointer-events:none`;
  document.body.appendChild(host);
  const root = createRoot(host);
  try {
    // 1) Measure each block; 2) spread them over pages; 3) draw the pages.
    flushSync(() => root.render(<MeasurementSheet data={data} margin={margin} measuring />));
    await settle(host);
    let measured = layout.measureSections(host);
    const stacked = data.set === 'womens' && layout.womensNeedsStacking(measured, SHEET_PAGE_HEIGHT, margin);
    if (stacked) {
      flushSync(() => root.render(<MeasurementSheet data={data} margin={margin} measuring womensStacked />));
      await settle(host);
      measured = layout.measureSections(host);
    }
    const pageLayout = layout.layoutSections(measured, SHEET_PAGE_HEIGHT, margin);
    flushSync(() => root.render(<MeasurementSheet data={data} margin={margin} layout={pageLayout} womensStacked={stacked} />));
    await settle(host);

    // No page taller than A4: in development it stops here; in production it
    // is reported and the sheet still goes out.
    const tall = layout.overflowingPages(host, SHEET_PAGE_HEIGHT);
    if (tall.length > 0) {
      const error = new Error(`measurement sheet: page taller than A4 (${tall.map((p) => `${p.page}: ${Math.round(p.height)}px`).join(', ')})`);
      if (import.meta.env.DEV) throw error;
      logError(error, { area: 'measurement_sheet', set: data.set, kind: data.kind, pages: tall });
    }

    const pages = Array.from(host.querySelectorAll<HTMLElement>('[data-sheet-page]'));
    const shots: string[] = [];
    for (const el of pages) {
      // 3x: about 290 dpi on A4 -- the thobe's lines stay sharp on paper (the page is an image so Arabic stays joined).
      const options = { pixelRatio: 3, backgroundColor: '#ffffff', cacheBust: true, width: SHEET_PAGE_WIDTH, height: SHEET_PAGE_HEIGHT };
      try {
        shots.push(await toPng(el, options));
      } catch {
        // A picture the browser may not copy (another site's logo or option
        // picture): the page without pictures rather than no sheet.
        shots.push(await toPng(el, { ...options, filter: (node) => !(node instanceof HTMLImageElement) }));
      }
    }
    return shots;
  } finally {
    root.unmount();
    host.remove();
  }
}

/** Each page one A4 sheet: nothing is cut over two. */
async function savePdf(pages: string[], fileName: string) {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  pages.forEach((png, i) => {
    if (i > 0) pdf.addPage();
    pdf.addImage(png, 'PNG', 0, 0, pageW, pageH);
  });
  pdf.save(fileName);
}

async function print(html: string, title: string) {
  const { printHtmlContent } = await import('../../utils/printManager');
  // The margin is in the pictures: the print document adds none of its own.
  await printHtmlContent(html, { paperSize: 'A4', skipRawDevice: true, title, pageMarginMm: 0 });
}

const photoLinks = (paths: string[]) => getOrderImageUrls(paths).catch(() => ({} as Record<string, string>));

const DEFAULT_DEPS: SheetExportDeps = { loadDicts, loadShop, renderPages, savePdf, print, photoLinks };

/**
 * Each picture exactly one A4 sheet (printed with no margin of the print
 * document's own, `pageMarginMm: 0`), a page break after each but the last.
 * More specific than the print document's rules for pictures, so they win.
 */
export const SHEET_PRINT_CSS = '#seen-print-root > img.seen-sheet-page { display: block !important; width: 210mm !important; height: 297mm !important;'
  + ' max-width: none !important; object-fit: contain; margin: 0 !important; padding: 0 !important; }';

export function sheetPrintHtml(pages: readonly string[]): string {
  const imgs = pages.map((src, i) => {
    const pageBreak = i < pages.length - 1 ? 'break-after:page;page-break-after:always;' : '';
    return `<img class="seen-sheet-page" src="${src}" alt="" style="${pageBreak}" />`;
  });
  return `<style>${SHEET_PRINT_CSS}</style>${imgs.join('')}`;
}

/** A stable text of a piece, to find the identical ones. */
const pieceKey = (p: SheetPieceInput) => JSON.stringify(p.values ?? {}, (_k, v) => (v && typeof v === 'object' && !Array.isArray(v)
  ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, (v as Record<string, unknown>)[k]])) : v)) + JSON.stringify(p.extras ?? []) + JSON.stringify(p.photos ?? []);

/** The pieces with the same measurements, options, notes and extras together, in order of their first piece. */
export function groupIdenticalPieces(pieces: readonly SheetPieceInput[]): { numbers: number[]; piece: SheetPieceInput }[] {
  const groups = new Map<string, { numbers: number[]; piece: SheetPieceInput }>();
  pieces.forEach((p, i) => {
    const key = pieceKey(p);
    const g = groups.get(key);
    if (g) g.numbers.push(i + 1);
    else groups.set(key, { numbers: [i + 1], piece: p });
  });
  return [...groups.values()];
}

export async function exportMeasurementSheet(input: SheetExportInput, deps: SheetExportDeps = DEFAULT_DEPS): Promise<void> {
  const [dicts, shop] = await Promise.all([deps.loadDicts(input.secondLang), deps.loadShop(input.tenantId)]);
  const { pieces, ...rest } = input;
  const date = new Date();
  const paths = [...new Set((pieces ?? []).flatMap((p) => p.photos ?? []))];
  const links = paths.length && deps.photoLinks ? await deps.photoLinks(paths) : {};
  const sheets: MeasurementSheetData[] = pieces && pieces.length > 0
    ? groupIdenticalPieces(pieces).map(({ numbers, piece }) => buildMeasurementSheet({
      ...rest, values: piece.values, extras: piece.extras, dicts, shopName: shop.name, logoUrl: shop.logoUrl, date,
      extraPhotos: (piece.photos ?? []).map((p) => links[p]).filter(Boolean),
      piece: pieces.length > 1 ? { numbers, total: pieces.length, name: piece.name } : null,
    }))
    : [buildMeasurementSheet({ ...rest, dicts, shopName: shop.name, logoUrl: shop.logoUrl, date })];
  const pages: string[] = [];
  for (const data of sheets) pages.push(...await deps.renderPages(data, SHEET_EXPORT_MARGIN));
  if (input.mode === 'pdf') {
    await deps.savePdf(pages, sheetFileName(sheets[0].customerName, dicts.ar, sheets[0].orderNumber));
    return;
  }
  await deps.print(sheetPrintHtml(pages), lookup(dicts.ar, 'measurement_sheet.title') ?? 'measurements');
}
