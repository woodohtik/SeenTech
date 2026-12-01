import React from 'react';
import { supabase } from '../../lib/supabase/client';
import { buildMeasurementSheet, sheetFileName, lookup, type MeasurementSheetData, type MeasurementSheetInput } from './measurementSheetData';

/**
 * «ورقة المقاسات» to PDF or to the printer (seen-measurement-templates-task.md,
 * phase 6). The sheet is rendered off screen and each A4 page captured as an
 * image (html-to-image), so Arabic stays joined and right to left in any
 * PDF viewer and on any printer; the PDF is jsPDF, the print the shared A4
 * print document. html-to-image, jsPDF, react-dom/client and the second
 * language's file load on the click only (none in the first bundle).
 */
type Dict = Record<string, unknown>;

export interface SheetExportInput extends Omit<MeasurementSheetInput, 'dicts' | 'shopName' | 'logoUrl' | 'date'> {
  mode: 'pdf' | 'print';
  tenantId: string;
}

export interface SheetExportDeps {
  loadDicts: (secondLang: 'en' | 'ur') => Promise<{ ar: Dict; second: Dict }>;
  loadShop: (tenantId: string) => Promise<{ name: string; logoUrl: string | null }>;
  /** The pages as PNG data links; `margin` 45 px (12 mm) for the PDF, 0 for print. */
  renderPages: (data: MeasurementSheetData, margin: number) => Promise<string[]>;
  savePdf: (pages: string[], fileName: string) => Promise<void>;
  print: (html: string, title: string) => Promise<void>;
}

const PDF_MARGIN = 45;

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

async function renderPages(data: MeasurementSheetData, margin: number): Promise<string[]> {
  const [{ createRoot }, { flushSync }, { toPng }, { default: MeasurementSheet, SHEET_PAGE_WIDTH }] = await Promise.all([
    import('react-dom/client'), import('react-dom'), import('html-to-image'), import('./MeasurementSheet'),
  ]);
  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = `position:fixed;left:-20000px;top:0;width:${SHEET_PAGE_WIDTH}px;background:#fff;z-index:-1;pointer-events:none`;
  document.body.appendChild(host);
  const root = createRoot(host);
  try {
    flushSync(() => root.render(<MeasurementSheet data={data} margin={margin} />));
    await nextFrame();
    await (document as Document & { fonts?: { ready: Promise<unknown> } }).fonts?.ready;
    await Promise.all(Array.from(host.querySelectorAll('img')).map((img) => (img.complete ? null
      : new Promise((r) => { img.addEventListener('load', r, { once: true }); img.addEventListener('error', r, { once: true }); }))));
    const pages = Array.from(host.querySelectorAll<HTMLElement>('[data-sheet-page]'));
    const shots: string[] = [];
    for (const el of pages) {
      // 3x: about 290 dpi on A4 -- the thobe's lines stay sharp on paper (the page is an image so Arabic stays joined).
      const options = { pixelRatio: 3, backgroundColor: '#ffffff', cacheBust: true };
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

async function savePdf(pages: string[], fileName: string) {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  pages.forEach((png, i) => {
    const { width, height } = pdf.getImageProperties(png);
    const h = (height * pageW) / width;
    // A page taller than A4 (a very long list) goes on over the next sheets.
    for (let top = 0, first = true; top < h - 0.5; top += pageH, first = false) {
      if (i > 0 || !first) pdf.addPage();
      pdf.addImage(png, 'PNG', 0, -top, pageW, h);
    }
  });
  pdf.save(fileName);
}

async function print(html: string, title: string) {
  const { printHtmlContent } = await import('../../utils/printManager');
  await printHtmlContent(html, { paperSize: 'A4', skipRawDevice: true, title });
}

const DEFAULT_DEPS: SheetExportDeps = { loadDicts, loadShop, renderPages, savePdf, print };

export async function exportMeasurementSheet(input: SheetExportInput, deps: SheetExportDeps = DEFAULT_DEPS): Promise<void> {
  const [dicts, shop] = await Promise.all([deps.loadDicts(input.secondLang), deps.loadShop(input.tenantId)]);
  const data = buildMeasurementSheet({ ...input, dicts, shopName: shop.name, logoUrl: shop.logoUrl, date: new Date() });
  const pages = await deps.renderPages(data, input.mode === 'pdf' ? PDF_MARGIN : 0);
  if (input.mode === 'pdf') {
    await deps.savePdf(pages, sheetFileName(data.customerName, dicts.ar));
    return;
  }
  const html = pages.map((src) => `<img src="${src}" alt="" style="width:100%;display:block;page-break-after:always;break-after:page" />`).join('');
  await deps.print(html, lookup(dicts.ar, 'measurement_sheet.title') ?? 'measurements');
}
