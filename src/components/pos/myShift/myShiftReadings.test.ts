import { describe, expect, it } from 'vitest';
import { myShiftSummary } from './myShiftReadings';

// seen-reports-by-role-study.md, section 3.4 (phase 3): «ورديتي».
describe('myShiftSummary', () => {
  it('my invoices, my manual discounts, my sales by method, my returns -- cancelled orders left out', () => {
    const r = myShiftSummary(
      [
        { status: 'completed', discount_amount: 10 },
        { status: 'delivered', discount_amount: 0 },
        { status: 'cancelled', discount_amount: 50 },
        { status: 'sewing', discount_amount: '5' },
      ],
      [
        { method: 'cash', amount: 100 },
        { method: 'network', amount: 60 },
        { method: 'cash', amount: '40' },
      ],
      [{ total_amount: 30 }, { total_amount: '20' }],
    );
    expect(r).toEqual({
      invoices: 3,
      discounts: { count: 2, amount: 15 },
      byMethod: [{ method: 'cash', amount: 140 }, { method: 'network', amount: 60 }],
      returns: { count: 2, amount: 50 },
    });
  });
});
