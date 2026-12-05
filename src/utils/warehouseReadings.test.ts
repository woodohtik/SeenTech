import { describe, expect, it } from 'vitest';
import { fabricNeed, stockTakeDifferences } from './warehouseReadings';

// seen-reports-by-role-study.md, section 3.7 (phase 3): the warehouse keeper's readings.
describe('fabricNeed', () => {
  it('the open shortages by fabric: what the orders still need, against the stock, the most short first', () => {
    const r = fabricNeed(
      [
        { fabric_id: 'f1', order_id: 'o1', needed: 3, deducted: 1 },
        { fabric_id: 'f1', order_id: 'o2', needed: 2.5, deducted: 0 },
        { fabric_id: 'f2', order_id: 'o3', needed: 1, deducted: 0.5 },
        { fabric_id: 'f3', order_id: 'o4', needed: 2, deducted: 2 },   // fully taken: nothing short
      ],
      new Map([['f1', { name: 'قطن', quantity: 1 }], ['f2', { name: 'صوف', quantity: 0 }]]),
    );
    expect(r).toEqual([
      { fabricId: 'f1', name: 'قطن', short: 4.5, orders: 2, inStock: 1 },
      { fabricId: 'f2', name: 'صوف', short: 0.5, orders: 1, inStock: 0 },
    ]);
  });
});

describe('stockTakeDifferences', () => {
  it('only the lines that differ, the costliest first, with the net cost', () => {
    const r = stockTakeDifferences([
      { product_name: 'أ', variance_qty: -2, total_variance_cost: -40 },
      { product_name: 'ب', variance_qty: 0, total_variance_cost: 0 },
      { product_name: 'ج', variance_qty: 1, total_variance_cost: 100 },
    ]);
    expect(r.lines.map((l) => l.name)).toEqual(['ج', 'أ']);
    expect(r.netCost).toBe(60);
  });
});
