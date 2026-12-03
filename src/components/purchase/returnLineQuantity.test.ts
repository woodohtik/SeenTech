import { describe, it, expect } from 'vitest';
import { withLineQuantity, returnLinesFromOrder } from './returnLineQuantity';

// seen-live-audit-round3-2026-12-03-task.md T2: «إرجاع بضاعة» from a purchase
// order filled the whole quantity (3), and returning one piece meant deleting
// the line and adding it again. Each line now takes a quantity, up to what
// the order bought.
const line = { itemId: 'i1', name: 'شماغ', quantity: 3, unit: 'piece', conversionRate: 1, baseQuantity: 3, pricePerUnit: 40, total: 120 };

describe('return lines from a purchase order', () => {
  it('start at the bought quantity, with that as the most that can go back', () => {
    const [l] = returnLinesFromOrder([line]);
    expect(l.quantity).toBe(3);
    expect(l.maxQuantity).toBe(3);
  });

  it('one piece back: quantity, base quantity and total follow', () => {
    const [l] = returnLinesFromOrder([line]);
    expect(withLineQuantity(l, 1)).toMatchObject({ quantity: 1, baseQuantity: 1, total: 40, maxQuantity: 3 });
  });

  it('never more than the order bought', () => {
    const [l] = returnLinesFromOrder([line]);
    expect(withLineQuantity(l, 5).quantity).toBe(3);
  });

  it('never zero or below', () => {
    const [l] = returnLinesFromOrder([line]);
    expect(withLineQuantity(l, 0).quantity).toBe(0.01);
    expect(withLineQuantity(l, -2).quantity).toBe(0.01);
  });

  it('a unit bought by the metre roll keeps its conversion', () => {
    const roll = { ...line, unit: 'roll', conversionRate: 30, baseQuantity: 60, quantity: 2, total: 200, pricePerUnit: 100 };
    const [l] = returnLinesFromOrder([roll]);
    expect(withLineQuantity(l, 0.5)).toMatchObject({ quantity: 0.5, baseQuantity: 15, total: 50 });
  });
});
