import { describe, it, expect } from 'vitest';
import { computeCartTotals, computePaidRemaining, CartTotalsItem } from './cartTotals';

describe('computeCartTotals', () => {
  it('returns all zeros for an empty cart', () => {
    const totals = computeCartTotals([], { enabled: true, vatRate: 15 }, 'fixed', 0);
    expect(totals).toEqual({
      isTaxEnabled: true,
      vatRate: 15,
      subTotalAmount: 0,
      calculatedDiscountAmount: 0,
      discountedSubtotal: 0,
      taxAmount: 0,
      totalAmount: 0,
      offerDiscountAmount: 0,
    });
  });

  it('skips tax entirely when tax is disabled', () => {
    const cart: CartTotalsItem[] = [{ price: 100, quantity: 2, taxType: 'exclusive' }];
    const totals = computeCartTotals(cart, { enabled: false, vatRate: 15 }, 'fixed', 0);
    expect(totals.isTaxEnabled).toBe(false);
    expect(totals.subTotalAmount).toBe(200);
    expect(totals.taxAmount).toBe(0);
    expect(totals.totalAmount).toBe(200);
  });

  it('falls back to tax-enabled when taxSettings.trn is set but enabled is undefined', () => {
    const cart: CartTotalsItem[] = [{ price: 100, quantity: 1, taxType: 'exclusive' }];
    const totals = computeCartTotals(cart, { trn: '300000000000003', vatRate: 15 }, 'fixed', 0);
    expect(totals.isTaxEnabled).toBe(true);
    expect(totals.taxAmount).toBe(15);
  });

  it('treats missing/null taxSettings as tax disabled', () => {
    const cart: CartTotalsItem[] = [{ price: 100, quantity: 1, taxType: 'exclusive' }];
    expect(computeCartTotals(cart, null, 'fixed', 0).isTaxEnabled).toBe(false);
    expect(computeCartTotals(cart, undefined, 'fixed', 0).isTaxEnabled).toBe(false);
  });

  it('computes exclusive tax on top of the price', () => {
    const cart: CartTotalsItem[] = [{ price: 100, quantity: 2, taxType: 'exclusive' }];
    const totals = computeCartTotals(cart, { enabled: true, vatRate: 15 }, 'fixed', 0);
    expect(totals.subTotalAmount).toBe(200);
    expect(totals.taxAmount).toBe(30);
    expect(totals.totalAmount).toBe(230);
  });

  it('extracts tax from an inclusive price instead of adding it', () => {
    const cart: CartTotalsItem[] = [{ price: 115, quantity: 1, taxType: 'inclusive' }];
    const totals = computeCartTotals(cart, { enabled: true, vatRate: 15 }, 'fixed', 0);
    expect(totals.subTotalAmount).toBeCloseTo(100, 2);
    expect(totals.taxAmount).toBeCloseTo(15, 2);
    expect(totals.totalAmount).toBeCloseTo(115, 2);
  });

  it('charges no tax on an exempt item even when tax is enabled', () => {
    const cart: CartTotalsItem[] = [{ price: 100, quantity: 1, taxType: 'exempt' }];
    const totals = computeCartTotals(cart, { enabled: true, vatRate: 15 }, 'fixed', 0);
    expect(totals.subTotalAmount).toBe(100);
    expect(totals.taxAmount).toBe(0);
    expect(totals.totalAmount).toBe(100);
  });

  it('defaults an item with no taxType to exclusive', () => {
    const cart: CartTotalsItem[] = [{ price: 100, quantity: 1 }];
    const totals = computeCartTotals(cart, { enabled: true, vatRate: 15 }, 'fixed', 0);
    expect(totals.taxAmount).toBe(15);
  });

  it('sums a mixed cart of exclusive, inclusive, and exempt items correctly', () => {
    const cart: CartTotalsItem[] = [
      { price: 100, quantity: 1, taxType: 'exclusive' }, // base 100, tax 15
      { price: 115, quantity: 1, taxType: 'inclusive' }, // base 100, tax 15
      { price: 50, quantity: 1, taxType: 'exempt' },     // base 50, tax 0
    ];
    const totals = computeCartTotals(cart, { enabled: true, vatRate: 15 }, 'fixed', 0);
    expect(totals.subTotalAmount).toBeCloseTo(250, 2);
    expect(totals.taxAmount).toBeCloseTo(30, 2);
    expect(totals.totalAmount).toBeCloseTo(280, 2);
  });

  it('applies a percent discount to the subtotal and reduces tax by the same ratio', () => {
    const cart: CartTotalsItem[] = [{ price: 100, quantity: 2, taxType: 'exclusive' }]; // subtotal 200, tax 30
    const totals = computeCartTotals(cart, { enabled: true, vatRate: 15 }, 'percent', 10);
    expect(totals.calculatedDiscountAmount).toBe(20);
    expect(totals.discountedSubtotal).toBe(180);
    // discount ratio 0.9 applied to the original tax amount
    expect(totals.taxAmount).toBeCloseTo(27, 2);
    expect(totals.totalAmount).toBeCloseTo(207, 2);
  });

  it('applies a fixed discount to what the customer pays, as the server does (P1.1, MONEY-04)', () => {
    const cart: CartTotalsItem[] = [{ price: 100, quantity: 2, taxType: 'exclusive' }]; // 200 + 30 = 230
    const totals = computeCartTotals(cart, { enabled: true, vatRate: 15 }, 'fixed', 50);
    expect(totals.totalAmount).toBe(180); // 230 - 50 (was 172.5 here and 180 on the server)
    expect(totals.discountedSubtotal).toBe(156.52);
    expect(totals.taxAmount).toBe(23.48);
    expect(totals.calculatedDiscountAmount).toBe(43.48); // the discount's pre-tax share
  });

  it('clamps a discount larger than the subtotal to the subtotal (never a negative total)', () => {
    const cart: CartTotalsItem[] = [{ price: 100, quantity: 1, taxType: 'exclusive' }];
    const totals = computeCartTotals(cart, { enabled: true, vatRate: 15 }, 'fixed', 999);
    expect(totals.calculatedDiscountAmount).toBe(100);
    expect(totals.discountedSubtotal).toBe(0);
    expect(totals.taxAmount).toBe(0);
    expect(totals.totalAmount).toBe(0);
  });

  it('clamps a percent discount above 100% the same way', () => {
    const cart: CartTotalsItem[] = [{ price: 100, quantity: 1, taxType: 'exclusive' }];
    const totals = computeCartTotals(cart, { enabled: true, vatRate: 15 }, 'percent', 150);
    expect(totals.calculatedDiscountAmount).toBe(100);
    expect(totals.totalAmount).toBe(0);
  });

  it('ignores discountValue when it is zero or negative', () => {
    const cart: CartTotalsItem[] = [{ price: 100, quantity: 1, taxType: 'exclusive' }];
    expect(computeCartTotals(cart, { enabled: true, vatRate: 15 }, 'fixed', 0).calculatedDiscountAmount).toBe(0);
    expect(computeCartTotals(cart, { enabled: true, vatRate: 15 }, 'fixed', -10).calculatedDiscountAmount).toBe(0);
  });

  it('uses a default 15% vatRate when taxSettings.vatRate is missing', () => {
    const cart: CartTotalsItem[] = [{ price: 100, quantity: 1, taxType: 'exclusive' }];
    const totals = computeCartTotals(cart, { enabled: true }, 'fixed', 0);
    expect(totals.vatRate).toBe(15);
    expect(totals.taxAmount).toBe(15);
  });

  it('reports vatRate as 0 when tax is disabled, regardless of taxSettings.vatRate', () => {
    const cart: CartTotalsItem[] = [{ price: 100, quantity: 1, taxType: 'exclusive' }];
    const totals = computeCartTotals(cart, { enabled: false, vatRate: 15 }, 'fixed', 0);
    expect(totals.vatRate).toBe(0);
  });
});

describe('computePaidRemaining', () => {
  it('assumes fully paid when neither paidAmount nor remainingAmount is given', () => {
    expect(computePaidRemaining(100)).toEqual({ paidAmount: 100, remainingAmount: 0 });
  });

  it('derives remainingAmount from grandTotal - paidAmount when only paidAmount is given', () => {
    expect(computePaidRemaining(100, 40)).toEqual({ paidAmount: 40, remainingAmount: 60 });
  });

  it('treats a full payment as zero remaining', () => {
    expect(computePaidRemaining(100, 100)).toEqual({ paidAmount: 100, remainingAmount: 0 });
  });

  it('clamps a derived remaining to zero on overpayment, never negative', () => {
    expect(computePaidRemaining(100, 120)).toEqual({ paidAmount: 120, remainingAmount: 0 });
  });

  it('uses an explicitly given remainingAmount instead of deriving it', () => {
    // A caller that read paidAmount/remainingAmount from two independently
    // stored order fields rather than computing one from the other.
    expect(computePaidRemaining(100, 40, 55)).toEqual({ paidAmount: 40, remainingAmount: 55 });
  });

  it('clamps an explicitly given negative remainingAmount to zero', () => {
    expect(computePaidRemaining(100, 100, -5)).toEqual({ paidAmount: 100, remainingAmount: 0 });
  });

  it('coerces string-typed amounts the way order fields from the DB arrive', () => {
    expect(computePaidRemaining(100, '40' as any)).toEqual({ paidAmount: 40, remainingAmount: 60 });
  });
});

describe('computeCartTotals with offers (seen-promotional-offers-task.md)', () => {
  it('3 × 150 inclusive, the third free: the customer pays 300, the offers 150', () => {
    const r = computeCartTotals(
      [{ price: 150, quantity: 3, taxType: 'inclusive', offerDiscount: 150 }],
      { enabled: true, vatRate: 15 }, 'fixed', 0);
    expect(r.totalAmount).toBe(300);
    expect(r.offerDiscountAmount).toBe(150);
  });
  it('no offers: offerDiscountAmount 0 and the old figures', () => {
    const r = computeCartTotals([{ price: 100, quantity: 1, taxType: 'exclusive' }], { enabled: true, vatRate: 15 }, 'fixed', 0);
    expect(r.offerDiscountAmount).toBe(0);
    expect(r.totalAmount).toBe(115);
  });
});
