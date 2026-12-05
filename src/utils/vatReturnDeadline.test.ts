import { describe, expect, it } from 'vitest';
import { nextVatReturn } from './vatReturnDeadline';

/**
 * seen-reports-by-role-study.md, ف13: the tax tab shows the next return's
 * deadline. Quarterly (annual supplies up to 40 million riyals): the last day
 * of the month after the quarter -- Q3 2026 was due 31 October 2026 (ZATCA).
 */
describe('nextVatReturn (quarterly)', () => {
  it('5 Dec 2026: Q3 is past its date, the next is Q4, due 31 Jan 2027', () => {
    expect(nextVatReturn(new Date(2026, 11, 5))).toEqual({ year: 2026, quarter: 4, deadline: '2027-01-31', daysLeft: 57 });
  });
  it('20 Oct 2026: Q3 is still open, due 31 Oct 2026', () => {
    expect(nextVatReturn(new Date(2026, 9, 20))).toEqual({ year: 2026, quarter: 3, deadline: '2026-10-31', daysLeft: 11 });
  });
  it('on the deadline itself: that return, 0 days left', () => {
    expect(nextVatReturn(new Date(2026, 9, 31, 18))).toMatchObject({ quarter: 3, deadline: '2026-10-31', daysLeft: 0 });
  });
  it('1 Nov 2026: Q4', () => {
    expect(nextVatReturn(new Date(2026, 10, 1))).toMatchObject({ year: 2026, quarter: 4, deadline: '2027-01-31' });
  });
  it('Q1 is due 30 April, Q2 31 July', () => {
    expect(nextVatReturn(new Date(2027, 1, 10))).toMatchObject({ year: 2027, quarter: 1, deadline: '2027-04-30' });
    expect(nextVatReturn(new Date(2027, 6, 1))).toMatchObject({ year: 2027, quarter: 2, deadline: '2027-07-31' });
  });
});
