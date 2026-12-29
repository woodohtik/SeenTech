import { describe, expect, it } from 'vitest';
import { isApproval } from './approval';

// seen-salem-employee-task.md, phase 3, item 2: after «أحفظه؟» only these words save -- the whole message is the
// word, once the diacritics and the hamzas are gone. Anything else goes to Salem.
describe('isApproval', () => {
  it('the Arabic list, with or without hamzas and diacritics', () => {
    for (const w of ['ايه', 'إيه', 'أيوه', 'ايوه', 'نعم', 'نَعَم', 'تمام', 'احفظ', 'إحفظ', 'احفظه', 'اوكي', 'أوكي', 'طيب', 'توكل', 'توكّل']) {
      expect(isApproval(w), w).toBe(true);
    }
  });

  it('spaces and an end mark around the word are fine', () => {
    for (const w of [' تمام ', 'تمام.', 'ايه!', 'نعم؟', 'طيب،', 'تمـــام']) expect(isApproval(w), w).toBe(true);
  });

  it('English and Urdu have their own', () => {
    for (const w of ['yes', 'Yes', 'OK', 'okay', 'sure', 'save', 'save it', 'go ahead', 'ہاں', 'جی', 'جی ہاں', 'ٹھیک ہے', 'اوکے', 'محفوظ کریں']) {
      expect(isApproval(w), w).toBe(true);
    }
  });

  it('anything more is not a yes', () => {
    for (const w of ['ايه بس غيّر السعر', 'تمام بس السعر 50', 'لا', 'الغ', 'احفظه لو سمحت', 'تمامم', 'yes but 50', '', '   ', '👍', 'ايه ايه']) {
      expect(isApproval(w), w).toBe(false);
    }
  });
});
