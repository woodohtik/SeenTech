import { describe, expect, test, vi } from 'vitest';

vi.mock('../../lib/supabase/client', () => ({ supabase: {} }));

import { attributeEntries, lineSpecsText } from './OrderItemAttributes';
import { attachLineAttributes } from '../../services/taxInvoiceService';
import type { FieldSchema } from '../../types/expansion';

const f = (field_key: string, field_type: FieldSchema['field_type'], label_ar: string, extra: Partial<FieldSchema> = {}): FieldSchema => ({
  vertical_key: 'furniture', field_key, label_ar, field_type, applies_to: 'order_item', sort: 1, ...extra,
});

const furniture = [
  f('wood_type', 'select', 'نوع الخشب', { label_en: 'Wood type', options: ['زان', 'سويد'], options_i18n: { en: ['Beech', 'Swedish pine'] } }),
  f('width_cm', 'number', 'العرض (سم)', { label_en: 'Width (cm)' }),
  f('lining', 'bool', 'بطانة', { label_en: 'Lining' }),
  f('color', 'text', 'اللون', { label_en: 'Colour' }),
];

// seen-verticals-readiness-task.md Phase 3: the line specs are shown and printed.
describe('a line\'s specs', () => {
  test('in the schema order, translated, yes/no as ✓/✗, empty values hidden', () => {
    const attrs = { width_cm: 220, wood_type: 'زان', lining: false, color: '', quantityUnit: 'piece' };
    expect(attributeEntries(attrs, furniture, 'ar')).toEqual([
      { key: 'wood_type', label: 'نوع الخشب', value: 'زان' },
      { key: 'width_cm', label: 'العرض (سم)', value: '220' },
      { key: 'lining', label: 'بطانة', value: '✗' },
    ]);
    expect(lineSpecsText(attrs, furniture, 'en')).toBe('Wood type: Beech · Width (cm): 220 · Lining: ✗');
  });

  test("men's tailoring: its options are columns, not attributes -- nothing new to show", () => {
    const mens = [f('collar_type', 'select', 'نوع الياقة', { vertical_key: 'mens_tailoring', options: ['كلاسيكي'] })];
    expect(attributeEntries({ quantityUnit: 'piece', fabricManual: false, fabricPerPieceMeters: 0 }, mens, 'ar')).toEqual([]);
    expect(lineSpecsText(null, mens, 'ar')).toBe('');
  });

  // seen-order-inline-customer-task.md, question 15: the additions' photos are for the tailor -- never on the invoice.
  test('the photos of «إضافات أخرى» are not in an invoice line\'s specs', () => {
    const mens = [f('collar_type', 'select', 'نوع الياقة', { vertical_key: 'mens_tailoring', options: ['كلاسيكي'] })];
    expect(lineSpecsText({ quantityUnit: 'piece', additions_images: ['t/o/1.webp'] }, mens, 'ar')).toBe('');
  });
});

describe('an invoice\'s lines get the order lines\' specs', () => {
  test('in order, custom lines only', () => {
    const items: Array<Record<string, any>> = [{ type: 'custom', garmentType: 'كنب' }, { type: 'ready_made', name: 'وسادة' }, { type: 'custom', garmentType: 'كرسي' }];
    const out = attachLineAttributes(items, [{ attributes: { wood_type: 'زان' } }, { attributes: { wood_type: 'سويد' } }]);
    expect(out[0].attributes).toEqual({ wood_type: 'زان' });
    expect((out[1] as any).attributes).toBeUndefined();
    expect(out[2].attributes).toEqual({ wood_type: 'سويد' });
  });

  test('not when the counts differ (never another line\'s specs)', () => {
    const items = [{ type: 'custom' }, { type: 'custom' }];
    expect(attachLineAttributes(items, [{ attributes: { a: 1 } }])).toBe(items);
  });

  test('a line that already has attributes keeps them', () => {
    const items = [{ type: 'custom', attributes: { wood_type: 'زان' } }];
    expect(attachLineAttributes(items, [{ attributes: { wood_type: 'سويد' } }])[0].attributes).toEqual({ wood_type: 'زان' });
  });
});

// Wave 2 (item 8): a furniture line's warranty reaches the invoice's specs.
describe('a line warranty on the invoice', () => {
  test('«مدة الضمان (شهر): 12» in the line specs', () => {
    const fields = [{ field_key: 'warranty_months', label_ar: 'مدة الضمان (شهر)', field_type: 'number', applies_to: 'order_item', sort: 11, vertical_key: 'furniture' }] as any;
    expect(lineSpecsText({ warranty_months: 12 }, fields, 'ar')).toBe('مدة الضمان (شهر): 12');
  });
});

// Wave 3 (item 3): a specialty line's sizes reach the invoice's line specs.
describe('a line size matrix on the invoice', () => {
  test('«S×10 · M×20» in the line specs', () => {
    const matrix = [{ size: 'S', qty: 10, meters: 1 }, { size: 'M', qty: 20, meters: 1 }, { size: 'L', qty: 0, meters: 1 }];
    expect(lineSpecsText({ size_matrix: matrix }, [], 'ar')).toBe('S×10 · M×20');
  });
});
