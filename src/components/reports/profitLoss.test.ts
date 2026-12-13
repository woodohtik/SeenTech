import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { averageCostByItem, costsOf, inDateRange, profitAndLoss, profitForRange } from './profitLoss';

const order = (o: Record<string, unknown>) => ({ status: 'delivered', totalAmount: 0, taxAmount: 0, items: [], ...o }) as any;

describe('profitLoss (seen-role-readings-gaps-task.md, phase 1)', () => {
  it('a timestamp on the last day of the range counts', () => {
    const range = { start: '2026-12-01', end: '2026-12-10' };
    expect(inDateRange('2026-12-10T08:00:00+00:00', range)).toBe(true);
    expect(inDateRange('2026-12-01', range)).toBe(true);
    expect(inDateRange('2026-11-30T23:00:00+00:00', range)).toBe(false);
    expect(inDateRange('2026-12-11T00:00:00+00:00', range)).toBe(false);
    expect(inDateRange('2026-12-11', { start: '', end: '' })).toBe(true);
  });

  it('cost from the received purchases, the margin on sales before tax', () => {
    const avg = averageCostByItem([
      { status: 'received', items: [{ itemId: 'cloth', total: 100, quantity: 10 }] },
      { status: 'draft', items: [{ itemId: 'cloth', total: 999, quantity: 1 }] },
    ] as any);
    expect(avg.get('cloth')).toBe(10);
    const orders = [order({ totalAmount: 230, taxAmount: 30, items: [{ type: 'custom', fabricId: 'cloth', consumedMeters: 4 }] })];
    const costs = costsOf(orders, avg, [{ amount: 20 }]);
    expect(costs).toEqual({ cogs: 40, operatingExpenses: 20 });
    const pl = profitAndLoss(orders, costs);
    expect(pl.netSalesExclVat).toBe(200);
    expect(pl.netProfit).toBe(140);
    expect(pl.netMargin).toBe(70);
    expect(pl.grossMargin).toBe(80);
  });

  it('a period as the reports count it: test data and cancelled orders left out, the last day in', () => {
    const pl = profitForRange({
      orders: [
        order({ orderDate: '2026-12-10T08:00:00+00:00', totalAmount: 115, taxAmount: 15 }),
        order({ orderDate: '2026-12-05T08:00:00+00:00', totalAmount: 115, taxAmount: 15, isTest: true }),
        order({ orderDate: '2026-12-05T08:00:00+00:00', totalAmount: 115, taxAmount: 15, status: 'cancelled' }),
        order({ orderDate: '2026-11-30T08:00:00+00:00', totalAmount: 115, taxAmount: 15 }),
      ],
      purchaseOrders: [],
      shiftPayouts: [{ amount: 10, occurred_at: '2026-12-10T09:00:00+00:00' }, { amount: 99, occurred_at: '2026-11-01T09:00:00+00:00' }],
    }, { start: '2026-12-01', end: '2026-12-10' });
    expect(pl.netSalesExclVat).toBe(100);
    expect(pl.operatingExpenses).toBe(10);
    expect(pl.netMargin).toBe(90);
  });

  it('the reports page counts with these, not a copy', () => {
    const src = readFileSync('src/components/Reports.tsx', 'utf8');
    expect(src).toContain('averageCostByItem(purchaseOrders)');
    expect(src).toMatch(/costsOf\(nonCancelledOrders, avgCostByItemId, filteredShiftPayouts\)/);
    expect(src).toMatch(/profitAndLoss\(nonCancelledOrders, costsStats\)/);
    // The orders' dates by their day, like the payouts' (the last day was left out).
    expect(src).toContain('inDateRange(order.orderDate, dateRange)');
  });
});

// seen-full-live-test-2026-12-13-task.md, م2: «هامش الربح 100%» with no cost recorded (the fabric «خارجي») misleads.
describe('how much of the sales has a cost', () => {
  const avg = new Map([['cloth', 10]]);
  it('no line with a cost: 0; every line: 100; half the sales: 50', async () => {
    const { costCoverage, marginReading } = await import('./profitLoss');
    const outside = order({ totalAmount: 150, items: [{ type: 'custom', price: 150, quantity: 1 }] });
    const costed = order({ totalAmount: 150, items: [{ type: 'custom', fabricId: 'cloth', price: 150, quantity: 1 }] });
    expect(costCoverage([outside], avg)).toBe(0);
    expect(costCoverage([costed], avg)).toBe(100);
    expect(costCoverage([outside, costed], avg)).toBe(50);
    expect(costCoverage([], avg)).toBeNull();
    expect(costCoverage([order({ items: [{ type: 'ready_made', itemId: 'button', price: 5, quantity: 2 }] })], avg)).toBe(0);
    expect(marginReading({ netSalesExclVat: 0, costCoverage: null } as any)).toBe('none');
    expect(marginReading({ netSalesExclVat: 130, costCoverage: 0 } as any)).toBe('no_cost');
    expect(marginReading({ netSalesExclVat: 130, costCoverage: 50 } as any)).toBe('partial');
    expect(marginReading({ netSalesExclVat: 130, costCoverage: 100 } as any)).toBe('full');
  });
  it('the month on «الرئيسية» carries it', () => {
    const pl = profitForRange({ orders: [order({ orderDate: '2026-12-05', totalAmount: 150, taxAmount: 19.57, items: [{ type: 'custom', price: 150, quantity: 1 }] })], purchaseOrders: [], shiftPayouts: [] }, { start: '2026-12-01', end: '2026-12-31' });
    expect(pl.costCoverage).toBe(0);
  });
});
