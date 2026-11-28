import { describe, expect, it } from 'vitest';
import { fieldsForGarment } from './garmentFields';

// seen-open-verticals-task.md, wave 1 (women's tailoring item 2): a field
// shows for the garments it belongs to -- an abaya's «نوع العباية» only on an
// abaya; a field for every garment always.
const f = (field_key: string, show_for_garments: string[] | null = null) => ({ field_key, show_for_garments } as any);
const fields = [f('garment_type'), f('abaya_style', ['عباية']), f('neck_shape', ['جلابية', 'فستان سهرة']), f('embroidery')];

describe('fieldsForGarment', () => {
  it('an abaya: its own fields and the common ones', () => {
    expect(fieldsForGarment(fields, 'عباية').map((x) => x.field_key)).toEqual(['garment_type', 'abaya_style', 'embroidery']);
  });
  it('an evening dress: no abaya fields', () => {
    expect(fieldsForGarment(fields, 'فستان سهرة').map((x) => x.field_key)).toEqual(['garment_type', 'neck_shape', 'embroidery']);
  });
  it('no garment chosen yet: the common fields only', () => {
    expect(fieldsForGarment(fields, '').map((x) => x.field_key)).toEqual(['garment_type', 'embroidery']);
  });
});

import { defaultPerPieceMeters } from './garmentFields';

// The shop's default fabric for a garment (women's tailoring item 2).
describe('defaultPerPieceMeters', () => {
  const defaults = [{ garment_type: 'عباية', meters: 3.5 }, { garment_type: 'تنورة', meters: 1.5 }];
  it("the garment's figure", () => expect(defaultPerPieceMeters(defaults, 'عباية')).toBe(3.5));
  it('no figure for that garment: none (typed by hand as before)', () => expect(defaultPerPieceMeters(defaults, 'طقم')).toBeNull());
  it('no garment chosen: none', () => expect(defaultPerPieceMeters(defaults, '')).toBeNull());
});
