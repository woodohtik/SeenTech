import { describe, expect, test } from 'vitest';
import { attachOfferShares, invoiceOfferRows, offersFromSnapshot } from './invoiceOffers';
import { allocateInvoiceLines, totalsFromLines } from '../invoiceLayout';

// seen-promotional-offers-task.md, phase 8: the offers on a printed invoice.
describe('allocateInvoiceLines with offers', () => {
  test('3 thobes × 150 inclusive, the third free: one line 300 = 260.87 + 39.13, the offer 130.43 before VAT', () => {
    const [line] = allocateInvoiceLines([{ unitPrice: 150, quantity: 3, taxType: 'inclusive', offerDiscount: 150 }], { subtotal: 260.87, discount: 0, vatAmount: 39.13 }, 0.15);
    expect(line.base).toBe(391.3);
    expect(line.offerShare).toBe(130.43);
    expect(line.taxable).toBe(260.87);
    expect(line.vat).toBe(39.13);
    expect(line.total).toBe(300);
  });
  test('200 + 150 + 150, «buy 2 the third free» on the 150s: 140, 105, 105 = 350', () => {
    const lines = allocateInvoiceLines([
      { unitPrice: 200, quantity: 1, taxType: 'inclusive', offerDiscount: 60 },
      { unitPrice: 150, quantity: 2, taxType: 'inclusive', offerDiscount: 90 },
    ], { subtotal: 304.35, discount: 0, vatAmount: 45.65 }, 0.15);
    expect(lines.map((l) => l.total)).toEqual([140, 210]);
    expect(lines.reduce((s, l) => s + l.taxable, 0)).toBeCloseTo(304.35, 2);
  });
  test('the manual discount spreads over what the lines come to after their offers', () => {
    const lines = allocateInvoiceLines([
      { unitPrice: 100, quantity: 2, taxType: 'exclusive', offerDiscount: 100 },
      { unitPrice: 100, quantity: 1, taxType: 'exclusive' },
    ], { subtotal: 180, discount: 20, vatAmount: 27 }, 0.15);
    expect(lines.map((l) => [l.offerShare, l.discountShare, l.taxable])).toEqual([[100, 10, 90], [0, 10, 90]]);
  });
  test('no offers: as before (offerShare 0)', () => {
    const [line] = allocateInvoiceLines([{ unitPrice: 115, quantity: 1, taxType: 'inclusive' }], { subtotal: 100, discount: 0, vatAmount: 15 }, 0.15);
    expect([line.offerShare, line.taxable, line.vat]).toEqual([0, 100, 15]);
  });
  test('totalsFromLines takes each line after its offer', () => {
    expect(totalsFromLines([{ unitPrice: 150, quantity: 3, taxType: 'inclusive', offerDiscount: 150 }], 'inclusive', 0.15))
      .toEqual({ subtotal: 260.87, discount: 0, taxableAmount: 260.87, vatAmount: 39.13, grandTotal: 300 });
  });
});

describe('invoiceOfferRows', () => {
  test('one offer: its name, licence and the whole net', () => {
    expect(invoiceOfferRows([{ name: 'الثالث مجاناً', amount: 150, licenseNo: 'L-9' }], 130.43)).toEqual([{ name: 'الثالث مجاناً', licenseNo: 'L-9', net: 130.43 }]);
  });
  test('two offers: split by what each took off, adding up to the net exactly', () => {
    const rows = invoiceOfferRows([{ name: 'أ', amount: 100 }, { name: 'ب', amount: 50 }], 130.43);
    expect(rows.map((r) => r.net)).toEqual([86.95, 43.48]);
  });
  test('no offers, or nothing off: no rows', () => {
    expect(invoiceOfferRows(undefined, 10)).toEqual([]);
    expect(invoiceOfferRows([{ name: 'أ', amount: 10 }], 0)).toEqual([]);
  });
});

describe('offersFromSnapshot and attachOfferShares', () => {
  test('the snapshot gives name, amount and licence; anything else gives none', () => {
    expect(offersFromSnapshot([{ id: 'x', name: 'عرض', amount: 50, licenseNo: null, rule: {} }])).toEqual([{ name: 'عرض', amount: 50, licenseNo: null }]);
    expect(offersFromSnapshot(null)).toEqual([]);
  });
  test('each line takes the share of its own row, matched by name, quantity and price', () => {
    const items = [{ name: 'ثوب فاخر', quantity: 1, price: 200 }, { name: 'ثوب', quantity: 2, price: 150 }, { name: 'شماغ', quantity: 1, price: 50 }];
    const rows = [{ name: 'ثوب', quantity: 2, price: 150, offer_discount: 90 }, { name: 'ثوب فاخر', quantity: 1, price: 200, offer_discount: 60 }, { name: 'شماغ', quantity: 1, price: 50, offer_discount: 0 }];
    expect(attachOfferShares(items, rows).map((i) => i.offerDiscount)).toEqual([60, 90, undefined]);
  });
  test('a tailoring line printed by its garment type matches its row', () => {
    expect(attachOfferShares([{ garmentType: 'ثوب', quantity: 3, price: 150 }], [{ name: 'طلب تفصيل', garment_type: 'ثوب', quantity: 3, price: 150, offer_discount: 150 }])[0].offerDiscount).toBe(150);
  });
});
