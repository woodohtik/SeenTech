import { describe, expect, it } from 'vitest';
import { monthToDate, riyadhDate, toMoney, type RawMoneyReadings } from './moneyReadings';

// seen-reports-by-role-study.md, phase 5b: a period's money is the database's
// (report_money_readings, its cases in src/shared/readingsCases.json).
const raw: RawMoneyReadings = {
  from: '2026-12-01', to: '2026-12-06',
  sales: { orders: 3, gross: 402.5, tax: 52.5, returns: 23, returns_tax: 3, net: 379.5, net_ex_tax: 330, avg_order: 126.5 },
  discounts: { manual: 10, offers: 5 },
  collected: { total: 265, by_method: { cash: 100, network: 115, bank_transfer: 50 } },
  receivables: { as_of: '2026-12-06', total: 337.5, d0_30: 187.5, d31_60: 0, d61_plus: 150 },
  on_time: { delivered: 2, on_time: 1 },
  turnaround_days: 2.7,
  customers: { total: 3, returning: 1 },
};

describe('a period\'s money, from the database', () => {
  it('the day in Riyadh, whatever the device\'s clock says', () => {
    expect(riyadhDate(new Date('2026-12-06T20:59:00Z'))).toBe('2026-12-06');
    expect(riyadhDate(new Date('2026-12-06T21:00:00Z'))).toBe('2026-12-07');
  });

  it('this month so far, in Riyadh', () => {
    expect(monthToDate(new Date('2026-11-30T21:30:00Z'))).toEqual({ from: '2026-12-01', to: '2026-12-01' });
    expect(monthToDate(new Date('2026-12-06T09:00:00Z'))).toEqual({ from: '2026-12-01', to: '2026-12-06' });
  });

  it('net sales, money in by method, and what is owed by age -- as the database counted them', () => {
    expect(toMoney(raw)).toEqual({
      netSales: 379.5,
      collected: { cash: 100, network: 115, bank_transfer: 50 },
      aging: { upTo30: 187.5, upTo60: 0, over60: 150, total: 337.5 },
    });
  });

  it('without the money (no permission): zeros, not someone else\'s numbers', () => {
    expect(toMoney({ ...raw, sales: { ...raw.sales, net: null }, collected: null, receivables: null })).toEqual({
      netSales: 0, collected: {}, aging: { upTo30: 0, upTo60: 0, over60: 0, total: 0 },
    });
  });
});
