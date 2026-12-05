import { describe, expect, it } from 'vitest';
import { isLateOrder, localDateKey } from './orderLateness';

/**
 * seen-reports-by-role-study.md, ف1 (Q3): «متأخر» = its delivery date has
 * passed and it is not delivered -- not «older than 7 days» (Reports counted
 * an order due in two weeks as late, and one due yesterday made 3 days ago
 * as on time).
 */
const today = new Date(2026, 11, 5, 10, 0); // 5 Dec 2026, local
const order = (deliveryDate: string | null, status = 'in_progress') => ({ status, deliveryDate });

describe('isLateOrder', () => {
  it('due yesterday, still in the workshop: late', () => {
    expect(isLateOrder(order('2026-12-04'), [], today)).toBe(true);
  });
  it('due today: not late yet', () => {
    expect(isLateOrder(order('2026-12-05'), [], today)).toBe(false);
  });
  it('made long ago, due in two weeks: not late', () => {
    expect(isLateOrder(order('2026-12-19'), [], today)).toBe(false);
  });
  it('a date with a time is read as its day', () => {
    expect(isLateOrder(order('2026-12-04T23:30:00'), [], today)).toBe(true);
  });
  it('delivered or cancelled: never late', () => {
    expect(isLateOrder(order('2026-11-01', 'delivered'), [], today)).toBe(false);
    expect(isLateOrder(order('2026-11-01', 'cancelled'), [], today)).toBe(false);
  });
  it('ready but not collected, past its date: late (not delivered)', () => {
    expect(isLateOrder(order('2026-12-01', 'ready'), [], today)).toBe(true);
  });
  it('no delivery date: not counted', () => {
    expect(isLateOrder(order(null), [], today)).toBe(false);
    expect(isLateOrder(order(''), [], today)).toBe(false);
  });
});

describe('localDateKey', () => {
  it('the local day as YYYY-MM-DD', () => {
    expect(localDateKey(new Date(2026, 0, 3, 23, 59))).toBe('2026-01-03');
  });
});
