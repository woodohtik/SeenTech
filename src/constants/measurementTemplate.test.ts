import { describe, expect, it } from 'vitest';
import { MEASUREMENT_FIELDS, WOMENS_MEASUREMENT_FIELDS, validateFieldNotes } from './measurementFields';
import {
  MEASUREMENT_LIBRARY, isStoredInCustom, resolveMeasurementTemplate, fieldValue, withFieldValue, newCustomFieldKey,
  type TemplateRow,
} from './measurementTemplate';

// seen-measurement-templates-task.md, phase 1.
const row = (over: Partial<TemplateRow> & Pick<TemplateRow, 'field_key' | 'kind'>): TemplateRow => ({
  label_ar: null, label_en: null, label_ur: null, sort: 0, tier: 'basic', column_side: 'end',
  required: false, hidden: false, customer_visible: false, archived: false, zone: null, max_cm: 200, ...over,
});

describe('resolveMeasurementTemplate', () => {
  // seen-measurements-default-view-fields-style-on-order-task.md, question 4:
  // the nine basic ones shown, in today's places and numbers; the seven others off.
  it('a shop that changed nothing: the nine basic ones shown with today\'s numbers and columns, the seven others off (thobe)', () => {
    const t = resolveMeasurementTemplate([], 'thobe');
    const basic = MEASUREMENT_FIELDS.filter((f) => f.tier === 'basic');
    expect(t.filter((f) => f.slot > 0).map((f) => [f.key, f.slot, f.column, f.maxCm])).toEqual(basic.map((f) => [f.key, f.slot, f.column, f.maxCm]));
    expect(t.filter((f) => f.hidden).map((f) => f.key)).toEqual(MEASUREMENT_FIELDS.filter((f) => f.tier === 'advanced').map((f) => f.key));
    expect(t.every((f) => f.kind === 'builtin' && f.storage === 'top' && !f.required && f.tier === 'basic')).toBe(true);
  });

  it('and the women\'s: its basic ones shown, the others off', () => {
    const t = resolveMeasurementTemplate(undefined, 'womens');
    expect(t.filter((f) => f.slot > 0).map((f) => f.key)).toEqual(WOMENS_MEASUREMENT_FIELDS.filter((f) => f.tier === 'basic').map((f) => f.key));
  });

  it('an advanced one the shop turned on is shown like any other: no third state', () => {
    const t = resolveMeasurementTemplate([row({ field_key: 'waist', kind: 'builtin', sort: 14, hidden: false, tier: 'advanced' })], 'thobe');
    const waist = t.find((f) => f.key === 'waist')!;
    expect(waist.slot).toBe(10);
    expect(waist.tier).toBe('basic');
  });

  it('the nine basic ones are shown to the customer by default, the advanced ones not', () => {
    const t = resolveMeasurementTemplate([], 'thobe');
    expect(t.filter((f) => f.customerVisible).map((f) => f.key)).toEqual(MEASUREMENT_FIELDS.filter((f) => f.tier === 'basic').map((f) => f.key));
  });

  it('a measurement added from the library takes the next number, stored in custom', () => {
    const t = resolveMeasurementTemplate([row({ field_key: 'armhole', kind: 'library', sort: 17 })], 'thobe');
    const armhole = t.find((f) => f.key === 'armhole')!;
    expect(armhole.slot).toBe(10); // after the nine shown
    expect(armhole.storage).toBe('custom');
    expect(armhole.labelKey).toBe('measurements.library.armhole');
  });

  it('the old hips value comes back through the library, where it was stored (top level)', () => {
    const hips = resolveMeasurementTemplate([row({ field_key: 'hips', kind: 'library', sort: 17 })], 'thobe').find((f) => f.key === 'hips')!;
    expect(hips.storage).toBe('top');
    expect(isStoredInCustom('hips')).toBe(false);
  });

  it('the shop\'s own measurement, by its name, after the others', () => {
    const t = resolveMeasurementTemplate([row({ field_key: 'c_tk1abc', kind: 'custom', label_ar: 'طول التكة', label_en: 'Tikka', sort: 18 })], 'thobe');
    const own = t.find((f) => f.key === 'c_tk1abc')!;
    expect(own.labels).toEqual({ ar: 'طول التكة', en: 'Tikka', ur: null });
    expect(own.slot).toBe(10);
  });

  it('a reordered list numbers the fields in the new order; a hidden one keeps its value but has no number', () => {
    const rows = MEASUREMENT_FIELDS.map((f, i) => row({ field_key: f.key, kind: 'builtin', sort: 16 - i, tier: f.tier, column_side: f.column, hidden: f.key === 'neck' }));
    const t = resolveMeasurementTemplate(rows, 'thobe');
    const entered = t.filter((f) => f.slot > 0);
    expect(entered[0].key).toBe('neckFold');
    expect(entered.map((f) => f.slot)).toEqual([...Array(15)].map((_, i) => i + 1));
    expect(t.find((f) => f.key === 'neck')).toMatchObject({ hidden: true, slot: 0 });
  });

  it('an archived own measurement stays in the list (its values keep their name), not entered', () => {
    const t = resolveMeasurementTemplate([row({ field_key: 'c_old123', kind: 'custom', label_ar: 'قديم', archived: true, sort: 17 })], 'thobe');
    expect(t.find((f) => f.key === 'c_old123')).toMatchObject({ archived: true, slot: 0 });
  });

  it('a library key that no longer exists, or an own field without a name, is skipped', () => {
    const t = resolveMeasurementTemplate([row({ field_key: 'gone', kind: 'library' }), row({ field_key: 'c_noname', kind: 'custom' })], 'thobe');
    expect(t).toHaveLength(16);
  });
});

describe('values', () => {
  const tpl = resolveMeasurementTemplate([row({ field_key: 'armhole', kind: 'library', sort: 17 })], 'thobe');
  const armhole = tpl.find((f) => f.key === 'armhole')!;
  const chest = tpl.find((f) => f.key === 'chest')!;
  it('a built-in value at the top, a library one in custom', () => {
    const v = withFieldValue(withFieldValue({ length: 140 }, chest, 110), armhole, 24.5);
    expect(v).toEqual({ length: 140, chest: 110, custom: { armhole: 24.5 } });
    expect(fieldValue(v, armhole)).toBe(24.5);
    expect(fieldValue(v, chest)).toBe(110);
  });
  it('clearing a value removes its key, and an empty custom', () => {
    expect(withFieldValue({ custom: { armhole: 24.5 } }, armhole, 0)).toEqual({});
  });
});

describe('keys', () => {
  it('a new own key has the shape the database accepts', () => {
    expect(newCustomFieldKey()).toMatch(/^c_[a-z0-9]{3,16}$/);
  });
  it('the library has the sixteen of the tailor\'s sheet', () => {
    expect(MEASUREMENT_LIBRARY).toHaveLength(16);
  });
  it('notes accept the library and own keys, still not anything else', () => {
    expect(validateFieldNotes({ armhole: 'ضيق', c_tk1abc: 'x' })).toEqual({ ok: true, value: { armhole: 'ضيق', c_tk1abc: 'x' } });
    expect(validateFieldNotes({ 'chest x': 'x' })).toMatchObject({ ok: false, error: 'unknown_key' });
  });
});

describe('missingRequired', () => {
  it('names each required measurement with no value; a hidden or archived one never blocks', async () => {
    const { missingRequired } = await import('./measurementTemplate');
    const tpl = resolveMeasurementTemplate([
      row({ field_key: 'chest', kind: 'builtin', sort: 4, required: true }),
      row({ field_key: 'neck', kind: 'builtin', sort: 5, required: true, hidden: true }),
      row({ field_key: 'c_tk1abc', kind: 'custom', label_ar: 'طول التكة', sort: 17, required: true }),
    ], 'thobe');
    expect(missingRequired(tpl, { length: 140 }).map((f) => f.key)).toEqual(['chest', 'c_tk1abc']);
    expect(missingRequired(tpl, { chest: 110, custom: { c_tk1abc: 5 } })).toEqual([]);
  });
  it('a shop that changed nothing requires nothing (today\'s behaviour)', async () => {
    const { missingRequired } = await import('./measurementTemplate');
    expect(missingRequired(resolveMeasurementTemplate([], 'thobe'), {})).toEqual([]);
  });
});

describe('measurementRows with the shop\'s template', () => {
  it('a shop that changed nothing: today\'s rows (the old hips value included)', async () => {
    const { measurementRows } = await import('./measurementFields');
    const { setActiveMeasurementTemplate } = await import('./activeMeasurementTemplate');
    setActiveMeasurementTemplate('thobe', undefined);
    expect(measurementRows({ length: 140, hips: 90 }).map((r) => r.key)).toEqual(['length', 'hips']);
  });
  it('a shop with its own measurements: its order, its own values by name, notes included', async () => {
    const { measurementRows } = await import('./measurementFields');
    const { setActiveMeasurementTemplate } = await import('./activeMeasurementTemplate');
    const tpl = resolveMeasurementTemplate([
      row({ field_key: 'armhole', kind: 'library', sort: 0 }),
      row({ field_key: 'c_tk1abc', kind: 'custom', label_ar: 'طول التكة', sort: 18 }),
    ], 'thobe');
    setActiveMeasurementTemplate('thobe', tpl);
    try {
      const rows = measurementRows({ length: 140, custom: { armhole: 24, c_tk1abc: 5 }, fieldNotes: { c_tk1abc: 'ضيق' } });
      expect(rows.map((r) => [r.key, r.value])).toEqual([['armhole', 24], ['length', 140], ['c_tk1abc', 5]]);
      expect(rows.find((r) => r.key === 'armhole')?.labelKey).toBe('measurements.library.armhole');
      expect(rows.find((r) => r.key === 'c_tk1abc')).toMatchObject({ label: 'طول التكة', note: 'ضيق' });
    } finally {
      setActiveMeasurementTemplate('thobe', undefined);
    }
  });
});
