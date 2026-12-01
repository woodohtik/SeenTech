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
});
