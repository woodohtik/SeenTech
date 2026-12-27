import { describe, expect, it } from 'vitest';
import { IMPORT_ACCEPT, MAX_IMPORT_BYTES, importFileProblem, planImportRows, summarizeImport, type ImportContext, type SheetData } from './importFile';

// seen-salem-actions-inventory-task.md, phase 4 and founder question 9: the file is read in the browser;
// Salem gets a summary and the first 5 rows only; its column choices and defaults are applied here.

const ctx: ImportContext = {
  aliases: {},
  categoryOptions: [{ value: 'ready_made', label: 'جاهز' }, { value: 'fabric', label: 'قماش' }],
  existingSkus: new Set(['111']),
  existingBarcodes: new Set(),
  reasons: { invalid: 'ناقص أو غلط', duplicateSku: 'SKU مكرر', duplicateBarcode: 'باركود مكرر', unknownCategory: 'تصنيف مو موجود', unknownUnit: 'وحدة مو معروفة', unknownTaxType: 'ضريبة مو معروفة' },
};

const thirty = (): SheetData => {
  const raw: any[][] = [['الاسم', 'سعر البيع', 'التصنيف', 'SKU', 'الموسم']];
  for (let i = 1; i <= 30; i++) raw.push([`منتج ${i}`, i === 28 || i === 29 ? '' : 10 + i, 'جاهز', i === 30 ? '111' : '', i % 2 ? 'أبيض' : 'أسود']);
  return { headerRow: raw[0].map(String), raw };
};

describe('the file', () => {
  it('xlsx, xls and csv up to 5MB', () => {
    expect(IMPORT_ACCEPT).toBe('.xlsx,.xls,.csv');
    expect(MAX_IMPORT_BYTES).toBe(5 * 1024 * 1024);
    expect(importFileProblem({ name: 'a.xlsx', size: 1000 })).toBeNull();
    expect(importFileProblem({ name: 'a.CSV', size: 1000 })).toBeNull();
    expect(importFileProblem({ name: 'a.xlsx', size: MAX_IMPORT_BYTES + 1 })).toBe('size');
    expect(importFileProblem({ name: 'a.pdf', size: 10 })).toBe('type');
  });
});

describe('summarizeImport: what Salem gets', () => {
  it('the columns and how they map, the counts and their reasons, and the first 5 rows -- no more', () => {
    const text = summarizeImport('f-1', 'منتجات.xlsx', thirty(), ctx);
    expect(text).toContain('منتجات.xlsx');
    expect(text).toContain('رقم الملف: f-1');
    expect(text).toContain('«الاسم» ← name');
    expect(text).toContain('«الموسم» ← ما له حقل');
    expect(text).toContain('السليمة: 27');
    expect(text).toContain('ناقص أو غلط: 2');
    expect(text).toContain('SKU مكرر: 1');
    expect(text).toContain('منتج 5');
    expect(text).not.toContain('منتج 6');
    expect(text.split('\n').filter((l) => /^\d+\. /.test(l))).toHaveLength(5);
  });
});

describe('planImportRows: Salem\'s choices, applied in the browser', () => {
  it('as it is: 27 to add, 3 not', () => {
    const rows = planImportRows(thirty(), { columnOverrides: {}, defaults: {}, skipInvalid: true }, ctx);
    expect(rows.filter((r) => r.status === 'valid')).toHaveLength(27);
    expect(rows.filter((r) => r.status !== 'valid')).toHaveLength(3);
  });
  it('one price for the rows without one, and an unknown column into the description', () => {
    const rows = planImportRows(thirty(), { columnOverrides: { 'الموسم': 'description' }, defaults: { price: 25 }, skipInvalid: true }, ctx);
    const valid = rows.filter((r) => r.status === 'valid');
    expect(valid).toHaveLength(29);
    expect(valid.find((r) => r.name === 'منتج 29')!.resolved!.price).toBe(25);
    expect(valid.find((r) => r.name === 'منتج 1')!.resolved!.price).toBe(11);
    expect(valid.find((r) => r.name === 'منتج 1')!.resolved!.description).toBe('أبيض');
  });
  it('a missing column filled for every row (the category), a column ignored, a column mapped by hand', () => {
    const sheet: SheetData = { headerRow: ['البند', 'القيمة', 'ملاحظة'], raw: [['البند', 'القيمة', 'ملاحظة'], ['قماش أ', 30, 'x'], ['قماش ب', 40, 'y']] };
    const rows = planImportRows(sheet, { columnOverrides: { 'البند': 'name', 'القيمة': 'price', 'ملاحظة': 'ignore' }, defaults: { category: 'fabric', unit: 'meter' }, skipInvalid: true }, ctx);
    expect(rows.map((r) => r.status)).toEqual(['valid', 'valid']);
    expect(rows[0].resolved).toMatchObject({ name: 'قماش أ', price: 30, categoryKey: 'fabric', unit: 'meter', description: '' });
  });
});
