import { describe, expect, it } from 'vitest';
import { publicTemplate, publicMeasurementsView, publicCustomKeys } from './publicMeasurementTemplate.ts';
import type { TemplateRow } from '../constants/measurementTemplate.ts';

// seen-measurement-templates-task.md, phase 1 (question 8): the customer's
// link shows only the measurements marked for the customer; the basic nine
// by default.
const row = (over: Partial<TemplateRow> & Pick<TemplateRow, 'field_key' | 'kind'>): TemplateRow => ({
  label_ar: null, label_en: null, label_ur: null, sort: 0, tier: 'basic', column_side: 'end',
  required: false, hidden: false, customer_visible: false, archived: false, zone: null, max_cm: 200, ...over,
});

describe('the link\'s template', () => {
  it('a shop that changed nothing: the nine basic measurements', () => {
    expect(publicTemplate([], 'thobe').map((f) => f.key)).toEqual(['length', 'shoulder', 'sleeve', 'chest', 'neck', 'handWidth', 'midSleeveWidth', 'cuffLength', 'bottomWidth']);
  });
  it('plus the shop\'s own marked for the customer; not a hidden or unmarked one', () => {
    const rows = [
      row({ field_key: 'armhole', kind: 'library', sort: 17, customer_visible: true }),
      row({ field_key: 'c_staff1', kind: 'custom', label_ar: 'للخياط', sort: 18 }),
      row({ field_key: 'c_hidden', kind: 'custom', label_ar: 'مخفي', sort: 19, customer_visible: true, hidden: true }),
    ];
    const keys = publicTemplate(rows, 'thobe').map((f) => f.key);
    expect(keys).toContain('armhole');
    expect(keys).not.toContain('c_staff1');
    expect(keys).not.toContain('c_hidden');
    expect([...publicCustomKeys(publicTemplate(rows, 'thobe'))]).toEqual(['armhole']);
  });
  it('what the link may see: no notes, no custom value it does not show', () => {
    const fields = publicTemplate([row({ field_key: 'armhole', kind: 'library', sort: 17, customer_visible: true })], 'thobe');
    expect(publicMeasurementsView({ length: 140, fieldNotes: { length: 'x' }, custom: { armhole: 24, c_staff1: 9 } }, fields))
      .toEqual({ length: 140, custom: { armhole: 24 } });
  });
  it('with no custom value shown, no custom key at all', () => {
    expect(publicMeasurementsView({ length: 140, custom: { c_staff1: 9 } }, publicTemplate([], 'thobe'))).toEqual({ length: 140 });
  });
});

// seen-measurement-templates-task.md, phase 5: the link offers the shop's tailoring options.
describe('publicStyleOptions', () => {
  it('passes the shop\'s rows on, only the option columns, and drops a malformed one', async () => {
    const { publicStyleOptions } = await import('./publicMeasurementTemplate');
    const rows = publicStyleOptions([
      { group_key: 'collarType', option_key: 'c_ab12cd', kind: 'custom', label_ar: 'ياقة', label_en: null, label_ur: null, image_url: 'https://x/y.webp', sort: 1, hidden: false, tenant_id: 't1', id: 'r1' },
      { group_key: 'sleeves', option_key: 'x', kind: 'custom', label_ar: 'x', label_en: null, label_ur: null, image_url: null, sort: 0, hidden: false },
    ]);
    expect(rows).toEqual([{ group_key: 'collarType', option_key: 'c_ab12cd', kind: 'custom', label_ar: 'ياقة', label_en: null, label_ur: null, image_url: 'https://x/y.webp', sort: 1, hidden: false }]);
  });
});
