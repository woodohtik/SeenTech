import { describe, expect, it } from 'vitest';
import { THOBE_VIEW, THOBE_GEOMETRY, NECK_ARC, thobeFieldGeometry, thobeFieldAt } from './figureGeometry';
import { MEASUREMENT_FIELDS } from '../../constants/measurementFields';
import { MEASUREMENT_LIBRARY } from '../../constants/measurementLibrary';
import { resolveMeasurementTemplate, type TemplateRow } from '../../constants/measurementTemplate';

// seen-figure-template-thobe-redesign-task.md, phase 1: one source for where
// each measurement's box sits on the new thobe (880x1000) and how its
// measuring line runs -- read by the figure view, «بيانات ورسم» and the sheet.
const row = (over: Partial<TemplateRow> & Pick<TemplateRow, 'field_key' | 'kind'>): TemplateRow => ({
  label_ar: null, label_en: null, label_ur: null, sort: 0, tier: 'basic', column_side: 'end',
  required: false, hidden: false, customer_visible: false, archived: false, zone: null, max_cm: 200, ...over,
});
const inside = (p: { x: number; y: number }) => p.x >= 0 && p.x <= THOBE_VIEW.w && p.y >= 0 && p.y <= THOBE_VIEW.h;

describe('figureGeometry', () => {
  it('the canvas is 880x1000', () => expect(THOBE_VIEW).toEqual({ w: 880, h: 1000 }));

  it('each of the 16 measurements has its box, and a line or the collar arc, as the task\'s table', () => {
    for (const f of MEASUREMENT_FIELDS) {
      const g = THOBE_GEOMETRY[f.key];
      expect(g, f.key).toBeTruthy();
      expect(inside(g.at), f.key).toBe(true);
      expect(!!g.line || !!g.arc, f.key).toBe(true);
    }
    expect(THOBE_GEOMETRY.length).toMatchObject({ at: { x: 350, y: 640 }, line: [{ x: 350, y: 125 }, { x: 350, y: 938 }] });
    expect(THOBE_GEOMETRY.neck).toMatchObject({ at: { x: 592, y: 64 }, arc: NECK_ARC, lead: [{ x: 484, y: 90 }, { x: 507, y: 72 }] });
    expect(THOBE_GEOMETRY.bottomHem.lead).toEqual([{ x: 613, y: 936 }, { x: 628, y: 919 }]);
  });

  it('the library\'s measurements on the new canvas', () => {
    for (const m of MEASUREMENT_LIBRARY) expect(inside(m.at), m.key).toBe(true);
    expect(MEASUREMENT_LIBRARY.find((m) => m.key === 'armhole')!.at).toEqual({ x: 283, y: 230 });
    expect(MEASUREMENT_LIBRARY.find((m) => m.key === 'jabzorWidth')!.at).toEqual({ x: 440, y: 440 });
  });

  it('a template field: built-in from the table, library at its point, a shop\'s own beside its zone, else none', () => {
    const template = resolveMeasurementTemplate([
      row({ field_key: 'armhole', kind: 'library' }),
      row({ field_key: 'c_tied01', kind: 'custom', label_ar: 'مربوط', zone: 'chest' }),
      row({ field_key: 'c_free01', kind: 'custom', label_ar: 'حر' }),
    ], 'thobe');
    const by = (k: string) => template.find((f) => f.key === k)!;
    expect(thobeFieldGeometry(by('length'))).toBe(THOBE_GEOMETRY.length);
    expect(thobeFieldGeometry(by('armhole'))).toEqual({ at: { x: 283, y: 230 }, point: { x: 283, y: 230 } });
    const tied = thobeFieldGeometry(by('c_tied01'))!;
    expect(inside(tied.at)).toBe(true);
    expect(tied.point).toEqual(THOBE_GEOMETRY.chest.at);
    expect(thobeFieldGeometry(by('c_free01'))).toBeNull();
    expect(thobeFieldAt(by('length'))).toEqual({ x: 350, y: 640 });
  });
});
