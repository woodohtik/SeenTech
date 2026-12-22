import { describe, expect, it } from 'vitest';
import { buildMeasurementSheet, lookup, sheetFileName } from './measurementSheetData';
import { resolveMeasurementTemplate, type TemplateRow } from '../../constants/measurementTemplate';
import { resolveStyleOptions } from '../../constants/styleOptions';
import { formatMeasurement } from '../../utils/measurementUnits';
import ar from '../../i18n/locales/ar.json';
import en from '../../i18n/locales/en.json';
import ur from '../../i18n/locales/ur.json';

// seen-measurement-templates-task.md, phase 6: the measurement sheet --
// blank or filled, both languages, in the shop's order with its own
// measurements and options; the customer's phone never on it.
const row = (over: Partial<TemplateRow> & Pick<TemplateRow, 'field_key' | 'kind'>): TemplateRow => ({
  label_ar: null, label_en: null, label_ur: null, sort: 0, tier: 'basic', column_side: 'end',
  required: false, hidden: false, customer_visible: false, archived: false, zone: null, max_cm: 200, ...over,
});
const base = {
  set: 'thobe' as const, unit: 'cm' as const, dicts: { ar, second: en }, secondLang: 'en' as const,
  shopName: 'محل الاختبار', logoUrl: null, date: new Date('2026-11-30T12:00:00Z'),
};

describe('buildMeasurementSheet', () => {
  it('blank: every measurement numbered in the template\'s order, both names, a line to write on', () => {
    const template = resolveMeasurementTemplate([
      row({ field_key: 'c_tk1abc', kind: 'custom', label_ar: 'طول التكة', label_en: 'Tie length', sort: 0 }),
    ], 'thobe');
    const sheet = buildMeasurementSheet({ ...base, kind: 'blank', template, groups: resolveStyleOptions([]) });
    expect(sheet.fields[0]).toMatchObject({ n: 1, key: 'c_tk1abc', label: { ar: 'طول التكة', second: 'Tie length' }, value: '', note: '' });
    const length = sheet.fields.find((f) => f.key === 'length')!;
    expect(length.label).toEqual({ ar: ar.measurements.length, second: en.measurements.length });
    expect(length.at).not.toBeNull();
    expect(sheet.fields.every((f) => f.value === '')).toBe(true);
    expect(sheet.customerName).toBe('');
    expect(sheet.groups.find((g) => g.key === 'closureType')!.options.map((o) => [o.id, o.chosen])).toEqual([['buttons', false], ['zipper', false], ['snaps', false]]);
  });

  it('filled: the customer\'s values and notes, the chosen options marked, Urdu as the second language', () => {
    const template = resolveMeasurementTemplate([], 'thobe');
    const sheet = buildMeasurementSheet({
      ...base, kind: 'filled', template, groups: resolveStyleOptions([]), dicts: { ar, second: ur }, secondLang: 'ur',
      values: { length: 140, chest: 52.5, fieldNotes: { length: 'قصير قليلاً' }, closureType: 'snaps', phone: '0500000000' },
      customerName: 'أحمد', orderNumber: 1042,
    });
    expect(sheet.fields.find((f) => f.key === 'length')).toMatchObject({ value: '140', note: 'قصير قليلاً' });
    expect(sheet.fields.find((f) => f.key === 'chest')!.value).toBe(formatMeasurement(52.5, 'cm'));
    expect(sheet.groups.find((g) => g.key === 'closureType')!.options.find((o) => o.id === 'snaps')!.chosen).toBe(true);
    expect(sheet.text.title).toEqual({ ar: ar.measurement_sheet.title, second: ur.measurement_sheet.title });
    expect(sheet.orderNumber).toBe('1042');
    expect(JSON.stringify(sheet)).not.toContain('0500000000');
  });

  it('a chosen option the shop has since hidden is still on the filled sheet, marked', () => {
    const groups = resolveStyleOptions([{ group_key: 'collarType', option_key: 'mandarin2', kind: 'builtin', label_ar: null, label_en: null, label_ur: null, image_url: null, sort: 0, hidden: true }]);
    const filled = buildMeasurementSheet({ ...base, kind: 'filled', template: resolveMeasurementTemplate([], 'thobe'), groups, values: { collarType: 'mandarin2' } });
    expect(filled.groups.find((g) => g.key === 'collarType')!.options.find((o) => o.id === 'mandarin2')!.chosen).toBe(true);
    const blank = buildMeasurementSheet({ ...base, kind: 'blank', template: resolveMeasurementTemplate([], 'thobe'), groups });
    expect(blank.groups.find((g) => g.key === 'collarType')!.options.some((o) => o.id === 'mandarin2')).toBe(false);
  });
  // seen-splash-pickers-style-groups-google-signup-task.md, phase 4.
  it('a group the shop hid: not on a blank sheet; on a filled one only with the value chosen', () => {
    const groups = resolveStyleOptions([], [{ group_key: 'collarType', hidden: true }]);
    const template = resolveMeasurementTemplate([], 'thobe');
    const blank = buildMeasurementSheet({ ...base, kind: 'blank', template, groups });
    expect(blank.groups.map((g) => g.key)).not.toContain('collarType');
    expect(blank.groups).toHaveLength(12);
    const none = buildMeasurementSheet({ ...base, kind: 'filled', template, groups, values: {} });
    expect(none.groups.map((g) => g.key)).not.toContain('collarType');
    const chose = buildMeasurementSheet({ ...base, kind: 'filled', template, groups, values: { collarType: 'classic' } });
    expect(chose.groups.find((g) => g.key === 'collarType')!.options.find((o) => o.id === 'classic')!.chosen).toBe(true);
  });
});

// seen-order-sheet-untaxed-invoice-task.md, question 3: a filled sheet shows
// what was chosen only; a blank one keeps every option to tick by hand.
describe('the chosen options only (filled)', () => {
  const template = resolveMeasurementTemplate([], 'thobe');
  const groups = resolveStyleOptions([]);
  it('each group with a choice keeps that option alone; a group with none is left out', () => {
    const sheet = buildMeasurementSheet({ ...base, kind: 'filled', template, groups, values: { closureType: 'snaps', collarType: 'mandarin', cuttingType: 'qatari' } });
    expect(sheet.groups.map((g) => g.key)).toEqual(['collarType', 'closureType', 'cuttingType']);
    for (const g of sheet.groups) expect(g.options).toHaveLength(1);
    expect(sheet.groups.map((g) => g.options[0].id)).toEqual(['mandarin', 'snaps', 'qatari']);
    expect(sheet.groups.every((g) => g.options[0].chosen)).toBe(true);
  });
  it('nothing chosen: no groups at all', () => {
    expect(buildMeasurementSheet({ ...base, kind: 'filled', template, groups, values: { length: 140 } }).groups).toEqual([]);
  });
  it('the blank sheet keeps every group and every option', () => {
    const blank = buildMeasurementSheet({ ...base, kind: 'blank', template, groups, values: { closureType: 'snaps' } });
    expect(blank.groups).toHaveLength(groups.length);
    expect(blank.groups.map((g) => g.options.length)).toEqual(groups.map((g) => g.all.length));
    expect(blank.groups.flatMap((g) => g.options).some((o) => o.chosen)).toBe(false);
  });
  it('the piece\'s extras and its title on an order with more than one piece, both languages', () => {
    const sheet = buildMeasurementSheet({
      ...base, kind: 'filled', template, groups, values: {}, extras: ['تطريز على الصدر', 'جيب إضافي'],
      piece: { numbers: [1, 2], total: 3, name: 'ثوب صيفي' },
    });
    expect(sheet.extras).toEqual(['تطريز على الصدر', 'جيب إضافي']);
    expect(sheet.piece!.ar).toContain('1');
    expect(sheet.piece!.ar).toContain('2');
    expect(sheet.piece!.ar).toContain('ثوب صيفي');
    expect(sheet.piece!.ar).not.toMatch(/\{\{/);
    expect(sheet.piece!.second).toContain('ثوب صيفي');
    const one = buildMeasurementSheet({ ...base, kind: 'filled', template, groups, values: {}, piece: { numbers: [2], total: 2, name: 'ثوب' } });
    expect(one.piece!.ar).toContain('2');
    expect(buildMeasurementSheet({ ...base, kind: 'filled', template, groups, values: {} }).piece).toBeNull();
    expect(buildMeasurementSheet({ ...base, kind: 'blank', template, groups, extras: ['x'] }).extras).toEqual([]);
  });

  // seen-order-inline-customer-task.md, item 15: the photos of «إضافات أخرى» on a filled sheet only.
  it('the additions\' photos: on a filled sheet, none on a blank one', () => {
    expect(buildMeasurementSheet({ ...base, kind: 'filled', template, groups, values: {}, extraPhotos: ['https://x/1', 'https://x/2'] }).extraPhotos).toEqual(['https://x/1', 'https://x/2']);
    expect(buildMeasurementSheet({ ...base, kind: 'filled', template, groups, values: {} }).extraPhotos).toEqual([]);
    expect(buildMeasurementSheet({ ...base, kind: 'blank', template, groups, extraPhotos: ['https://x/1'] }).extraPhotos).toEqual([]);
  });
});

describe('lookup and the file name', () => {
  it('reads a nested key; a missing one is null', () => {
    expect(lookup(ar, 'measurements.length')).toBe(ar.measurements.length);
    expect(lookup(ar, 'measurements.nothing_here')).toBeNull();
  });
  it('مقاسات-<the customer>.pdf, and a blank sheet by itself', () => {
    expect(sheetFileName('أحمد علي', ar)).toBe(`${ar.measurement_sheet.file_prefix}-أحمد علي.pdf`);
    expect(sheetFileName('a/b:c', ar)).toBe(`${ar.measurement_sheet.file_prefix}-a-b-c.pdf`);
    expect(sheetFileName('', ar)).toBe(`${ar.measurement_sheet.file_prefix}.pdf`);
  });
  it('an order\'s sheet: مقاسات-<the customer>-<the order number>.pdf', () => {
    expect(sheetFileName('أحمد', ar, '1042')).toBe(`${ar.measurement_sheet.file_prefix}-أحمد-1042.pdf`);
    expect(sheetFileName('', ar, 7)).toBe(`${ar.measurement_sheet.file_prefix}-7.pdf`);
  });
});
