import { describe, expect, it } from 'vitest';
import { CASH_DIFFERENCE_LIMIT, flagShiftDifferences, monthRange, quarterRange } from './accountantReadings';

// seen-reports-by-role-study.md, section 3.3 (phase 3): the accountant's readings.
const now = new Date(2026, 11, 6, 10, 0); // 6 Dec 2026

describe('flagShiftDifferences', () => {
  it('a difference over 10 riyals either way is flagged (question 6)', () => {
    expect(CASH_DIFFERENCE_LIMIT).toBe(10);
    const r = flagShiftDifferences([
      { id: 'a', staff_name: 'أ', end_time: '2026-12-05T20:00:00Z', discrepancy: -12 },
      { id: 'b', staff_name: 'ب', end_time: '2026-12-04T20:00:00Z', discrepancy: 10 },
      { id: 'c', staff_name: 'ج', end_time: '2026-12-03T20:00:00Z', discrepancy: null },
    ]);
    expect(r.map((s) => [s.id, s.difference, s.flagged])).toEqual([['a', -12, true], ['b', 10, false], ['c', 0, false]]);
  });
});

describe('periods', () => {
  it('this month, as local midnights', () => {
    const m = monthRange(now);
    expect(new Date(m.from).getDate()).toBe(1);
    expect(new Date(m.from).getMonth()).toBe(11);
    expect(new Date(m.to).getMonth()).toBe(0);
  });
  it('a VAT quarter', () => {
    const q = quarterRange(2026, 4);
    expect(new Date(q.from).getMonth()).toBe(9);
    expect(new Date(q.to).getFullYear()).toBe(2027);
    expect(new Date(q.to).getMonth()).toBe(0);
  });
});
