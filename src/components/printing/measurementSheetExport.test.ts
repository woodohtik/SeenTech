import { describe, expect, it, vi } from 'vitest';
import { SHEET_EXPORT_MARGIN, exportMeasurementSheet, groupIdenticalPieces, type SheetExportDeps } from './measurementSheetExport';
import { resolveMeasurementTemplate } from '../../constants/measurementTemplate';
import { resolveStyleOptions } from '../../constants/styleOptions';
import ar from '../../i18n/locales/ar.json';
import ur from '../../i18n/locales/ur.json';

// seen-measurement-templates-task.md, phase 6: «تحميل PDF» saves
// مقاسات-<customer>.pdf; «طباعة» prints the same pages on A4.
const deps = (): SheetExportDeps & { calls: Record<string, unknown[]> } => {
  const calls: Record<string, unknown[]> = { render: [], pdf: [], print: [] };
  return {
    calls,
    loadDicts: vi.fn(async (lang: string) => ({ ar, second: lang === 'ur' ? ur : ar })),
    loadShop: vi.fn(async () => ({ name: 'محل', logoUrl: null })),
    renderPages: vi.fn(async (data, margin) => { calls.render.push({ data, margin }); return ['data:image/png;base64,AAA', 'data:image/png;base64,BBB']; }),
    savePdf: vi.fn(async (pages, fileName) => { calls.pdf.push({ pages, fileName }); }),
    print: vi.fn(async (html, title) => { calls.print.push({ html, title }); }),
  };
};
const input = {
  kind: 'filled' as const, set: 'thobe' as const, template: resolveMeasurementTemplate([], 'thobe'), groups: resolveStyleOptions([]),
  values: { length: 140 }, unit: 'cm' as const, secondLang: 'ur' as const, tenantId: 't1', customerName: 'أحمد',
};

describe('exportMeasurementSheet', () => {
  it('PDF: the pages with their margins, saved as مقاسات-<customer>.pdf, Urdu as the second language', async () => {
    const d = deps();
    await exportMeasurementSheet({ ...input, mode: 'pdf' }, d);
    expect(d.loadDicts).toHaveBeenCalledWith('ur');
    const r = d.calls.render[0] as { data: { shopName: string; text: { title: { second: string } } }; margin: number };
    expect(r.data.shopName).toBe('محل');
    expect(r.data.text.title.second).toBe(ur.measurement_sheet.title);
    expect(r.margin).toBeGreaterThan(0);
    expect(d.calls.pdf[0]).toEqual({ pages: ['data:image/png;base64,AAA', 'data:image/png;base64,BBB'], fileName: `${ar.measurement_sheet.file_prefix}-أحمد.pdf` });
    expect(d.print).not.toHaveBeenCalled();
  });
  // seen-order-sheet-untaxed-invoice-task.md, phase 1 item 4: the margin is in
  // the picture for print too (the print document adds none), each picture one
  // A4 sheet, a page break after each but the last -- no empty sheet at the end.
  it('print: the same 12 mm margin as the PDF, one image per A4 sheet, no break after the last', async () => {
    const d = deps();
    await exportMeasurementSheet({ ...input, mode: 'print' }, d);
    expect((d.calls.render[0] as { margin: number }).margin).toBe(SHEET_EXPORT_MARGIN);
    const { html } = d.calls.print[0] as { html: string };
    expect(html.match(/<img /g)).toHaveLength(2);
    expect(html.match(/break-after:page/g)).toHaveLength(1);
    expect(html.indexOf('break-after:page')).toBeLessThan(html.indexOf('BBB'));
    expect(html).toMatch(/width: 210mm !important; height: 297mm !important/);
    expect(html).not.toContain('@page');
    expect(d.savePdf).not.toHaveBeenCalled();
  });

  // seen-order-inline-customer-task.md, item 15: a piece's photos are read as links for its sheet; one that fails is left out.
  it('a piece\'s photos of its additions reach its sheet as links', async () => {
    const d = deps();
    const photoLinks = vi.fn(async (paths: string[]) => Object.fromEntries(paths.filter((p) => p !== 't/o/gone.webp').map((p) => [p, `https://x/${p}`])));
    await exportMeasurementSheet({ ...input, mode: 'pdf', pieces: [
      { values: { length: 140 }, name: 'ثوب', extras: ['جيب'], photos: ['t/o/1.webp', 't/o/gone.webp'] },
      { values: { length: 150 }, name: 'ثوب', extras: [] },
    ] }, { ...d, photoLinks });
    expect(photoLinks).toHaveBeenCalledWith(['t/o/1.webp', 't/o/gone.webp']);
    const sheets = d.calls.render.map((r) => (r as { data: { extraPhotos: string[] } }).data.extraPhotos);
    expect(sheets).toEqual([['https://x/t/o/1.webp'], []]);
  });

  it('an order\'s sheet is saved as مقاسات-<customer>-<order number>.pdf', async () => {
    const d = deps();
    await exportMeasurementSheet({ ...input, mode: 'pdf', orderNumber: 166 }, d);
    expect((d.calls.pdf[0] as { fileName: string }).fileName).toBe(`${ar.measurement_sheet.file_prefix}-أحمد-166.pdf`);
  });
});

// seen-order-sheet-untaxed-invoice-task.md, question 5.
describe('an order with several pieces', () => {
  const thobe = (length: number) => ({ length, closureType: 'snaps' });
  it('a sheet per piece one after another, identical pieces on one sheet, each saying which', async () => {
    const d = deps();
    await exportMeasurementSheet({
      ...input, mode: 'pdf', orderNumber: 9,
      pieces: [{ values: thobe(140), name: 'ثوب' }, { values: thobe(150), name: 'ثوب شتوي', extras: ['تطريز'] }, { values: { closureType: 'snaps', length: 140 }, name: 'ثوب' }],
    }, d);
    const sheets = d.calls.render.map((r) => (r as { data: { piece: { ar: string } | null; extras: string[]; fields: { key: string; value: string }[] } }).data);
    expect(sheets).toHaveLength(2);
    expect(sheets[0].piece!.ar).toContain('1');
    expect(sheets[0].piece!.ar).toContain('3');
    expect(sheets[0].fields.find((f) => f.key === 'length')!.value).toBe('140');
    expect(sheets[1].piece!.ar).toContain('2');
    expect(sheets[1].piece!.ar).toContain('ثوب شتوي');
    expect(sheets[1].extras).toEqual(['تطريز']);
    // Both sheets' pages in one file.
    expect((d.calls.pdf[0] as { pages: string[] }).pages).toHaveLength(4);
  });
  it('one piece: its sheet, with no piece line', async () => {
    const d = deps();
    await exportMeasurementSheet({ ...input, mode: 'print', pieces: [{ values: thobe(140), name: 'ثوب' }] }, d);
    expect(d.calls.render).toHaveLength(1);
    expect((d.calls.render[0] as { data: { piece: unknown } }).data.piece).toBeNull();
  });
  it('pieces that differ only in a note are not the same', () => {
    expect(groupIdenticalPieces([
      { values: { length: 140, fieldNotes: { length: 'a' } }, name: 'x' },
      { values: { length: 140, fieldNotes: { length: 'b' } }, name: 'x' },
      { values: { fieldNotes: { length: 'a' }, length: 140 }, name: 'x' },
    ]).map((g) => g.numbers)).toEqual([[1, 3], [2]]);
  });
});
