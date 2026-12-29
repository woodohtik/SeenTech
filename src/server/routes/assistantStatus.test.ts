import { describe, it, expect } from 'vitest';
import { dailyLimitFor } from './assistantStatus';

// seen-assistant-admin-task.md, phase 1 item 9: «باقي لك رسائل» counts from the shop's own limit when it has
// one (founder question 9: empty = the platform's), the same limit the chat route stops at.
describe('dailyLimitFor', () => {
  it('no limit of its own: the platform\'s', () => {
    expect(dailyLimitFor(200, null)).toBe(200);
    expect(dailyLimitFor('200', undefined)).toBe(200);
  });
  it('its own limit comes first, 0 included (no limit)', () => {
    expect(dailyLimitFor(200, 5)).toBe(5);
    expect(dailyLimitFor(200, 0)).toBe(0);
  });
  it('nothing set anywhere: no limit', () => {
    expect(dailyLimitFor(null, null)).toBe(0);
  });
});
