import { describe, expect, test } from 'vitest';
import { estimatedLtv, growthPercent, monthNames, monthlyEquivalent, parseRevenueReport, revenueByMonth } from './saasRevenue';

// seen-superadmin-audit-2026-12-10-task.md, phase 1: every figure on the
// platform dashboard comes from get_saas_revenue_report, read here.

describe('parseRevenueReport', () => {
  test('reads the server figures, numbers from strings, unpaid ids as a list', () => {
    const r = parseRevenueReport({
      total_revenue: '1998.00', mrr: '83.25', mrr_prev: 0, arr: '999.00', arpu: '83.25', paying_shops: 1,
      monthly: [{ month_start: '2026-12-01T00:00:00', revenue: '999.00' }],
      unpaid_paid_plan: ['a', 'b'],
    });
    expect(r).toEqual({
      totalRevenue: 1998, mrr: 83.25, mrrPrev: 0, arr: 999, arpu: 83.25, payingShops: 1,
      monthly: [{ monthStart: '2026-12-01T00:00:00', revenue: 999 }],
      unpaidPaidPlan: ['a', 'b'],
    });
  });

  test('nothing from the server is zero everywhere, not a made-up figure', () => {
    expect(parseRevenueReport(null)).toMatchObject({ mrr: 0, arr: 0, arpu: 0, payingShops: 0, totalRevenue: 0, monthly: [], unpaidPaidPlan: [] });
  });
});

describe('monthlyEquivalent', () => {
  test('a yearly plan: its price over 12 -- 999 a year is 83.25 a month', () => {
    expect(monthlyEquivalent(999, 'year')).toBe(83.25);
  });
  test('a monthly plan is its own price', () => {
    expect(monthlyEquivalent(120, 'month')).toBe(120);
  });
});

describe('growthPercent', () => {
  test('this month against last month', () => {
    expect(growthPercent(110, 100)).toBe(10);
    expect(growthPercent(50, 100)).toBe(-50);
  });
  test('no last month: no percentage (shown as «—»), never a made-up one', () => {
    expect(growthPercent(83.25, 0)).toBeNull();
    expect(growthPercent(0, 0)).toBeNull();
  });
});

test('the estimated lifetime value is 24 months of the real ARPU', () => {
  expect(estimatedLtv(83.25)).toBe(1998);
  expect(estimatedLtv(0)).toBe(0);
});

describe('monthNames', () => {
  test('twelve names, April and December included, in Arabic', () => {
    const names = monthNames('ar-SA-u-ca-gregory-nu-latn');
    expect(names).toHaveLength(12);
    expect(names[3]).toBe('أبريل');
    expect(names[11]).toBe('ديسمبر');
    expect(names.some((n) => /M\d/.test(n))).toBe(false);
  });
});

test('revenueByMonth: the last 12 months, each named, a month with no payment at 0', () => {
  const rows = revenueByMonth([{ monthStart: '2026-12-01T00:00:00', revenue: 999 }, { monthStart: '2026-04-01T00:00:00', revenue: 120 }], new Date('2026-12-10T12:00:00Z'), 'ar-SA-u-ca-gregory-nu-latn');
  expect(rows).toHaveLength(12);
  expect(rows[0]).toEqual({ key: '2026-01', label: 'يناير', revenue: 0 });
  expect(rows[3]).toEqual({ key: '2026-04', label: 'أبريل', revenue: 120 });
  expect(rows[11]).toEqual({ key: '2026-12', label: 'ديسمبر', revenue: 999 });
});
