import { describe, expect, it, vi } from 'vitest';
import { exportMeasurementSheet, type SheetExportDeps } from './measurementSheetExport';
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
  it('print: the pages without their own margin, one image per page', async () => {
    const d = deps();
    await exportMeasurementSheet({ ...input, mode: 'print' }, d);
    expect((d.calls.render[0] as { margin: number }).margin).toBe(0);
    const { html } = d.calls.print[0] as { html: string };
    expect(html.match(/<img /g)).toHaveLength(2);
    expect(html).toContain('page-break-after');
    expect(d.savePdf).not.toHaveBeenCalled();
  });
});
