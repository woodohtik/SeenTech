import { describe, it, expect } from 'vitest';
import { supplierAccountTotals, supplierAccountStatus } from './supplierAccount';

// seen-live-audit-round3-2026-12-03-task.md M4 (founder question 2, default
// taken): a goods return used to count as money paid ("paid 160" when the
// shop paid 120), and a supplier who owed the shop 40 read "settled in full".
const tx = (type: 'purchase' | 'payment' | 'adjustment', credit: number, debit: number) => ({ type, credit, debit });

describe('supplierAccountTotals', () => {
  it('the audit case: bought 120, paid 120 in cash, returned 40', () => {
    const totals = supplierAccountTotals([tx('purchase', 120, 0), tx('payment', 0, 120), tx('adjustment', 0, 40)]);
    expect(totals).toEqual({ purchases: 120, paid: 120, returned: 40, balance: -40 });
  });

  it('an order not yet paid is all still owed', () => {
    expect(supplierAccountTotals([tx('purchase', 120, 0)])).toEqual({ purchases: 120, paid: 0, returned: 0, balance: 120 });
  });

  it('an opening balance counts with the purchases', () => {
    expect(supplierAccountTotals([tx('adjustment', 300, 0), tx('payment', 0, 100)]).balance).toBe(200);
  });

  it('rounds to halalas', () => {
    expect(supplierAccountTotals([tx('purchase', 0.1, 0), tx('purchase', 0.2, 0)]).purchases).toBe(0.3);
  });
});

describe('supplierAccountStatus', () => {
  it('a supplier who owes the shop is not "settled"', () => {
    expect(supplierAccountStatus(-40)).toBe('shop_credit');
  });
  it('zero is settled', () => {
    expect(supplierAccountStatus(0)).toBe('settled');
  });
  it('owed to the supplier', () => {
    expect(supplierAccountStatus(120)).toBe('due');
    expect(supplierAccountStatus(10001)).toBe('high_due');
  });
});
