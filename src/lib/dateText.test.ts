import { describe, expect, it } from 'vitest';
import { dateText, dateTimeText, dayMonthYear, timeText } from './dateText';

const LRI = '⁦', FSI = '⁨', PDI = '⁩';
const at = new Date(2026, 11, 2, 1, 29); // 2 December 2026, 01:29

// seen-full-live-audit-2026-12-02-task.md, T5: in Arabic the shift window
// showed «‎/2026/12، 1:29 ص2» for 2/12/2026 1:29 ص, and the shift bar «ص 01:29».
// The locale's text carries hidden direction marks between the numbers, and
// it was put inside a left-to-right element.
describe('a date and a time as text, the same in every direction', () => {
  it('the date is day/month/year with two digits, kept left to right', () => {
    expect(dayMonthYear(at)).toBe('02/12/2026');
    expect(dateText(at)).toBe(`${LRI}02/12/2026${PDI}`);
    expect(dateText('2026-12-02T01:29:00')).toBe(`${LRI}02/12/2026${PDI}`);
  });

  it('the time has no hidden direction marks and is isolated from what is around it', () => {
    const ar = timeText(at, 'ar');
    expect(ar).toBe(`${FSI}01:29 ص${PDI}`);
    expect(ar).not.toMatch(/[‎‏؜]/);
    expect(timeText(at, 'en')).toBe(`${FSI}01:29 AM${PDI}`);
  });

  it('date and time together: the date first, then the time', () => {
    expect(dateTimeText(at, 'ar')).toBe(`${LRI}02/12/2026${PDI} ${FSI}01:29 ص${PDI}`);
  });

  it('nothing or nonsense is a dash, never "Invalid Date"', () => {
    for (const none of [null, undefined, '', 'not a date']) {
      expect(dateText(none)).toBe('-');
      expect(timeText(none, 'ar')).toBe('-');
      expect(dateTimeText(none, 'ar')).toBe('-');
    }
  });
});
