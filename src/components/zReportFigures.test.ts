import { describe, expect, it } from 'vitest';
import { zReportFigures } from './zReportFigures';
import type { ShiftTotals } from '../types';

// seen-live-audit-round4-2026-12-03-task.md, M2 and M3: the shift that sold
// 60, took it back (60) and collected 300 for a tailoring order.
const totals: ShiftTotals = {
  cash: 360, card: 0, bank_transfer: 0, credit: 0, cashReturns: 60, totalReturns: 60, returnCount: 1,
  expenses: 0, totalDeposits: 0, taxes: 0, totalSales: 60, grossSales: 60, discounts: 0, orderCollections: 300,
};

describe('zReportFigures', () => {
  it('net sales take the returns off', () => {
    expect(zReportFigures(totals).netSales).toBe(0);
  });

  it('net before tax takes the VAT off the net', () => {
    expect(zReportFigures({ ...totals, totalSales: 115, totalReturns: 0, taxes: 15 }).netBeforeTax).toBe(100);
  });

  it('reports the order collections, and none for a shift closed before they were counted', () => {
    expect(zReportFigures(totals).orderCollections).toBe(300);
    const { orderCollections: _gone, ...old } = totals;
    expect(zReportFigures(old as ShiftTotals).orderCollections).toBeNull();
  });
});
