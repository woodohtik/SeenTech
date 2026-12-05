import { describe, it, test, expect } from 'vitest';
import { STYLE_PREF_KEYS, applyStylePrefs, mergeStylePrefs, offeredStylePrefs, stylePrefsOf } from './customerStylePrefs';

// seen-merchant-trial-test-2026-11-26.md, phase 2 item 3 (question 4's
// default): one place for a customer's preferences -- the same fields as an
// order line -- filled into a new order and refreshed after each order.

const SAVED = {
  length: 145, sleeve: 62,
  collarType: 'stand', pocketType: 'visible', cuttingType: 'saudi', collarPadding: 'hard', closureType: 'buttons', closureVisibility: 'hidden',
};

test("a customer's preferences are their style fields, not their measurements", () => {
  expect(stylePrefsOf(SAVED)).toEqual({
    collarType: 'stand', pocketType: 'visible', cuttingType: 'saudi', collarPadding: 'hard', closureType: 'buttons', closureVisibility: 'hidden',
  });
  expect(stylePrefsOf(null)).toEqual({});
  expect(stylePrefsOf({ collarType: '', pocketType: null })).toEqual({});
});

test('a new line takes them over its defaults, keeping its own cloth and price', () => {
  const line = { garmentType: 'ثوب', price: 250, fabricId: 'f1', collarType: 'plain', collarPadding: 'soft', pocketType: 'single', cuffType: 'plain' };
  expect(applyStylePrefs(line, stylePrefsOf(SAVED))).toEqual({
    garmentType: 'ثوب', price: 250, fabricId: 'f1', cuffType: 'plain',
    collarType: 'stand', collarPadding: 'hard', pocketType: 'visible', cuttingType: 'saudi', closureType: 'buttons', closureVisibility: 'hidden',
  });
});

test("after an order, the customer's preferences are the order's choices; measurements stay", () => {
  const order = { collarType: 'classic', pocketType: 'hidden', price: 300, garmentType: 'ثوب' };
  const merged = mergeStylePrefs(SAVED, order);
  expect(merged).toMatchObject({ length: 145, sleeve: 62, collarType: 'classic', pocketType: 'hidden', cuttingType: 'saudi' });
  expect(merged).not.toHaveProperty('price');
  expect(merged).not.toHaveProperty('garmentType');
});

test('the keys are the order line style fields', () => {
  expect(STYLE_PREF_KEYS).toEqual(['collarType', 'cuffType', 'pocketType', 'chestStyle', 'shoulderStyle', 'cuttingType', 'collarPadding', 'closureType', 'closureVisibility', 'collarTip', 'pocketShape', 'cuffStyle', 'jabzorShape']);
});

test('the four new groups are preferences too (seen-measurement-templates-task.md, phase 5)', () => {
  expect(STYLE_PREF_KEYS).toEqual(expect.arrayContaining(['collarTip', 'pocketShape', 'cuffStyle', 'jabzorShape']));
  expect(stylePrefsOf({ collarTip: 'round', length: 140 })).toEqual({ collarTip: 'round' });
});

// seen-splash-pickers-style-groups-google-signup-task.md, question 5: a group
// the shop hid is not filled into a new order from the customer's preferences.
test("a hidden group's preference is not filled in; the others are", () => {
  expect(offeredStylePrefs(stylePrefsOf(SAVED), new Set(['collarType', 'closureType']))).toEqual({
    pocketType: 'visible', cuttingType: 'saudi', collarPadding: 'hard', closureVisibility: 'hidden',
  });
  expect(offeredStylePrefs(stylePrefsOf(SAVED), new Set())).toEqual(stylePrefsOf(SAVED));
});

// seen-customer-page-style-prefs-home-tab-task.md, phase 2: the customer page
// shows the tailoring preferences again; what the form holds is what is saved.
import { countStylePrefs, withStylePrefsFromForm, withoutStylePrefs } from './customerStylePrefs';
describe('the customer page saves the preferences it shows', () => {
  it('a new customer with nothing chosen saves none of the 13', () => {
    const saved = withStylePrefsFromForm({ length: 150, collarType: '', cuffType: undefined });
    for (const key of STYLE_PREF_KEYS) expect(saved, key).not.toHaveProperty(key);
    expect(saved).toEqual({ length: 150 });
  });
  it('«قلاب» and «سعودي» chosen are saved, with the measurements as they are', () => {
    const form = { length: 150, custom: { c_x: 3 }, collarType: 'classic', cuttingType: 'saudi' };
    expect(withStylePrefsFromForm(form)).toEqual(form);
  });
  it('a choice taken back is not saved (an old one is dropped too)', () => {
    expect(withStylePrefsFromForm({ neck: 40, collarType: '', pocketType: '  ' })).toEqual({ neck: 40 });
  });
  it('«مسح التفضيلات» empties the 13 and leaves the measurements', () => {
    const cleared = withoutStylePrefs({ neck: 40, collarType: 'classic', cuffStyle: 'plain' });
    expect(cleared.neck).toBe(40);
    for (const key of STYLE_PREF_KEYS) expect(cleared[key], key).toBeUndefined();
    expect(withStylePrefsFromForm(cleared)).toEqual({ neck: 40 });
  });
  it('counts what was chosen, not empty or unset values', () => {
    expect(countStylePrefs({ collarType: 'classic', cuttingType: 'saudi', pocketType: '', neck: 40 })).toBe(2);
    expect(countStylePrefs({ collarType: 'plain' })).toBe(0); // «plain» is no collar choice (an old default)
    expect(countStylePrefs(null)).toBe(0);
  });
});
