import { describe, expect, it } from 'vitest';
import { parseRiyadhTime, REMINDER_LIMIT } from './salemReminders';

// seen-salem-employee-task.md, phase 4, item 6: «ذكرني أكلم أبو فهد الساعة 5». Salem writes the reminder himself
// -- the one thing he writes -- for the person who asked, at most 20 waiting. The time is Riyadh's; a time
// already gone, or more than 30 days ahead, is refused (he asks «أي ساعة؟» when it is not clear).
const now = new Date('2026-12-29T09:00:00Z'); // 12:00 in Riyadh

describe('parseRiyadhTime', () => {
  it('Riyadh\'s 17:00 today is 14:00 UTC', () => {
    expect(parseRiyadhTime('2026-12-29T17:00', now)?.toISOString()).toBe('2026-12-29T14:00:00.000Z');
  });

  it('a time already gone, or too far, or not a time: refused', () => {
    expect(parseRiyadhTime('2026-12-29T11:00', now)).toBeNull();
    expect(parseRiyadhTime('2027-02-15T10:00', now)).toBeNull();
    expect(parseRiyadhTime('بكرة العصر', now)).toBeNull();
    expect(parseRiyadhTime('2026-13-40T10:00', now)).toBeNull();
  });

  it('20 waiting at most', () => {
    expect(REMINDER_LIMIT).toBe(20);
  });
});
