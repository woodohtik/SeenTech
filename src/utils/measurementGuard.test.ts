import { describe, expect, it } from 'vitest';
import { measurementWarnings, type GuardInput } from './measurementGuard';
import { MEASUREMENT_KEYS, WOMENS_MEASUREMENT_FIELDS } from '../constants/measurementFields';

// seen-measure-guard-task.md, phases 1 and 4: the rules, without a screen.
const IN = 2.54;
const thobe = MEASUREMENT_KEYS.map((key) => ({ key, storage: 'top' as const }));
const t = (key: string, params?: Record<string, unknown>) => `${key}${params ? ' ' + JSON.stringify(params) : ''}`;
const inch = (o: Record<string, number>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v * IN]));

function warn(values: Record<string, unknown>, more: Partial<GuardInput> = {}) {
  return measurementWarnings({ values, saved: {}, unit: 'inch', set: 'thobe', fields: thobe, t, labelOf: (k) => k, ...more });
}
const kinds = (w: ReturnType<typeof warn>, key: string) => (w[key] ?? []).map((x) => x.kind);
const fixOf = (w: ReturnType<typeof warn>, key: string, kind: string) => w[key]?.find((x) => x.kind === kind)?.fix;

// The customer's saved measurements in the mockup (inch), all usual and consistent.
const SAVED_IN = { length: 57, shoulder: 18, sleeve: 24.5, chest: 44, neck: 15, handWidth: 9, midSleeveWidth: 8, cuffLength: 3, bottomWidth: 30 };

describe('the four examples of the mockup, in a shop that measures in inches', () => {
  const values = inch({ ...SAVED_IN, length: 61, chest: 445, neck: 38, cuffLength: 30 });
  const w = warn(values, { saved: inch(SAVED_IN) });

  it('the length went from 57 to 61: a change, and 57 offered back', () => {
    expect(kinds(w, 'length')).toEqual(['change']);
    expect(fixOf(w, 'length', 'change')).toBe(57);
    expect(w.length[0].message).toContain('measurements.guard.change');
  });
  it('on the customer link the change is said to the customer («مقاسك المحفوظ»)', () => {
    const own = warn(values, { saved: inch(SAVED_IN), audience: 'customer' });
    expect(own.length[0].message).toContain('measurements.guard.change_customer');
    expect(own.length[0].fix).toBe(57);
  });
  it('the chest 445: a lost decimal point, 44½ offered', () => {
    expect(kinds(w, 'chest')).toEqual(['decimal']);
    expect(fixOf(w, 'chest', 'decimal')).toBe(44.5);
  });
  it('the neck 38: a number in cm in an inch shop, 15 offered', () => {
    expect(kinds(w, 'neck')).toEqual(['unit']);
    expect(fixOf(w, 'neck', 'unit')).toBe(15);
  });
  it('the cuff 30: a lost decimal point (3 offered), and longer than the sleeve', () => {
    expect(kinds(w, 'cuffLength')).toEqual(['decimal', 'relation']);
    expect(fixOf(w, 'cuffLength', 'decimal')).toBe(3);
    expect(w.cuffLength[1].fix).toBeUndefined();
  });
  it('nothing on the measurements that are usual and consistent', () => {
    expect(Object.keys(w).sort()).toEqual(['chest', 'cuffLength', 'length', 'neck']);
  });
});

describe('the same mistakes in a shop that measures in cm', () => {
  const saved = { length: 145, shoulder: 46, sleeve: 62, chest: 112, neck: 38, cuffLength: 8 };
  const w = warn({ ...saved, length: 155, chest: 1130, neck: 15, cuffLength: 30, sleeve: 25 }, { unit: 'cm', saved });

  it('a change from the saved length, 145 offered', () => {
    expect(kinds(w, 'length')).toEqual(['change']);
    expect(fixOf(w, 'length', 'change')).toBe(145);
  });
  it('1130: a lost decimal point, 113 offered', () => {
    expect(fixOf(w, 'chest', 'decimal')).toBe(113);
  });
  it('the neck 15: a number in inches in a cm shop, 38 offered', () => {
    expect(kinds(w, 'neck')).toEqual(['unit']);
    expect(fixOf(w, 'neck', 'unit')).toBe(38);
  });
  it('the cuff 30: a lost decimal point, and longer than the sleeve', () => {
    expect(kinds(w, 'cuffLength')).toEqual(['decimal', 'relation']);
    expect(fixOf(w, 'cuffLength', 'decimal')).toBe(3);
  });
});

describe('what raises nothing', () => {
  it('usual, consistent measurements, with or without a saved one', () => {
    expect(warn(inch(SAVED_IN))).toEqual({});
    expect(warn(inch(SAVED_IN), { saved: inch(SAVED_IN) })).toEqual({});
  });
  it('empty fields', () => {
    expect(warn({})).toEqual({});
  });
  it('a relation is checked only when both fields are filled', () => {
    expect(warn(inch({ cuffLength: 3 }))).toEqual({});
    expect(warn(inch({ sleeve: 24.5 }))).toEqual({});
    expect(kinds(warn(inch({ cuffLength: 7, sleeve: 6 })), 'cuffLength')).toEqual(['relation']);
  });
  it('a change within the limit is no change', () => {
    expect(warn(inch({ length: 58 }), { saved: inch({ length: 57 }) })).toEqual({});
  });
});

describe('the other reasons', () => {
  it('out of every usual size, with no suggestion: larger, and smaller', () => {
    const w = warn({ length: 250, shoulder: 5 }, { unit: 'cm' });
    expect(kinds(w, 'length')).toEqual(['range']);
    expect(w.length[0].fix).toBeUndefined();
    expect(w.length[0].message).toContain('measurements.guard.range_high');
    expect(w.shoulder[0].message).toContain('measurements.guard.range_low');
  });
  it('the change rule does not apply to a value out of range (the first warning is enough)', () => {
    const w = warn({ length: 250 }, { unit: 'cm', saved: { length: 145 } });
    expect(kinds(w, 'length')).toEqual(['range']);
  });
  it('the shoulder close to the chest, the sleeve longer than the length, the fold-over neck far from the neck', () => {
    const w = warn({ shoulder: 60, chest: 80, sleeve: 90, length: 80, neck: 40, neckFold: 47 }, { unit: 'cm' });
    expect(kinds(w, 'shoulder')).toEqual(['relation']);
    expect(kinds(w, 'sleeve')).toEqual(['relation']);
    expect(kinds(w, 'neckFold')).toEqual(['relation']);
    expect(w.length).toBeUndefined();
  });
  it('the number typed is what is checked, when the field kept its cap instead', () => {
    const w = warn({ chest: 200 }, { typed: { chest: 445 * IN } });
    expect(fixOf(w, 'chest', 'decimal')).toBe(44.5);
  });
});

describe("a shop's own measurements, and women's tailoring", () => {
  it("a shop's own measurement: a change from the saved one only (more than 8 cm)", () => {
    const fields = [{ key: 'c_abc123', storage: 'custom' as const }];
    const w = warn({ custom: { c_abc123: 900 } }, { unit: 'cm', fields, saved: { custom: { c_abc123: 880 } } });
    expect(kinds(w, 'c_abc123')).toEqual(['change']);
    expect(fixOf(w, 'c_abc123', 'change')).toBe(880);
    expect(warn({ custom: { c_abc123: 900 } }, { unit: 'cm', fields })).toEqual({});
  });
  it("women's: the thobe's range on the shared ones, 60 to 200 for the hips, a change only on its own", () => {
    const fields = WOMENS_MEASUREMENT_FIELDS.map((f) => ({ key: f.key, storage: 'top' as const }));
    const w = warn({ chest: 1000, hips: 300, backLength: 300, underBust: 90 }, { unit: 'cm', set: 'womens', fields, saved: { underBust: 70 } });
    expect(kinds(w, 'chest')).toEqual(['decimal']);
    expect(kinds(w, 'hips')).toEqual(['range']);
    expect(w.backLength).toBeUndefined();
    expect(kinds(w, 'underBust')).toEqual(['change']);
  });
});
