import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The golden paths went red on seen-order-speed-number-fields phase 3: they counted the drawer in the window's one
// «spinbutton», and a NumberField is a text box. «صافي الكاش الفعلي بالدرج» names its field now, so the count is
// found by its name -- and a screen reader says what the field is for.
describe('closing the shift', () => {
  it('the counted cash is named by its label', () => {
    const source = readFileSync('src/components/ShiftClosingModal.tsx', 'utf8');
    expect(source).toMatch(/<label htmlFor="shift-actual-cash"[^>]*>\{t\('shift_closing\.actual_cash_label'\)\}<\/label>/);
    expect(source).toMatch(/<NumberField\s+id="shift-actual-cash"/);
  });
});
