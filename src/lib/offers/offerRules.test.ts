import { describe, expect, test } from 'vitest';
import { describeKey, draftFromTemplate, offerExample, offerName, offerStatus, OFFER_TEMPLATES, rowToOffer, shopToday, validateOffer, type OfferDraft } from './offerRules';

// seen-promotional-offers-task.md, phase 6: what the settings screen says about an offer.
const draft = (over: Partial<OfferDraft> = {}): OfferDraft => ({ ...draftFromTemplate('tailor_third_free', 'فصّل ثوبين والثالث مجاناً', '2026-12-01'), ...over });

describe('offerStatus', () => {
  test.each([
    [{ is_active: false, starts_on: '2026-12-01', ends_on: null }, 'paused'],
    [{ is_active: true, starts_on: '2026-12-10', ends_on: null }, 'scheduled'],
    [{ is_active: true, starts_on: '2026-11-01', ends_on: '2026-12-03' }, 'ended'],
    [{ is_active: true, starts_on: '2026-12-01', ends_on: '2026-12-04' }, 'active'],
    [{ is_active: true, starts_on: '2026-12-04', ends_on: null }, 'active'],
  ] as const)('%o -> %s', (o, s) => expect(offerStatus(o, '2026-12-04')).toBe(s));

  test('the shop\'s day is the Saudi day', () => {
    expect(shopToday(new Date('2026-12-31T21:30:00Z'))).toBe('2027-01-01');
  });
});

describe('validateOffer (founder question 13)', () => {
  test('every template is valid as it starts', () => {
    for (const t of OFFER_TEMPLATES) expect(validateOffer(draftFromTemplate(t.key, 'x', '2026-12-01')), t.key).toEqual([]);
  });
  test.each([
    [{ name_ar: '  ' }, 'name'],
    [{ ends_on: '2026-11-30' }, 'dates'],
    [{ rule: { scope: { kind: 'tailoring' as const }, buyQty: 1.5, getQty: 1, getPercent: 100 } }, 'whole'],
    [{ rule: { scope: { kind: 'tailoring' as const }, buyQty: 2, getQty: 0, getPercent: 100 } }, 'whole'],
    [{ kind: 'scope_discount' as const, rule: { scope: { kind: 'all' as const }, mode: 'percent' as const, value: 95 } }, 'percent'],
    [{ kind: 'scope_discount' as const, rule: { scope: { kind: 'all' as const }, mode: 'percent' as const, value: 0.5 } }, 'percent'],
    [{ kind: 'bundle_price' as const, rule: { scope: { kind: 'all' as const }, bundleQty: 3, bundlePrice: 0 } }, 'bundle_price'],
    [{ kind: 'order_threshold' as const, rule: { scope: { kind: 'all' as const }, minAmount: 100, mode: 'amount' as const, value: 100 } }, 'amount_below_min'],
    [{ kind: 'quantity_tiers' as const, rule: { scope: { kind: 'all' as const }, tiers: [{ minQty: 3, percent: 95 }] } }, 'tiers'],
  ])('%o is refused: %s', (over, key) => {
    expect(validateOffer(draft(over as Partial<OfferDraft>))).toContain(key);
  });
});

describe('offerExample (the live example under the form)', () => {
  test('«the third free»: 3 x 150 = 450, the customer pays 300', () => {
    expect(offerExample(draft())).toEqual({ count: 3, price: 150, before: 450, after: 300 });
  });
  test('the second at half price: 2 x 150 = 300, pays 225', () => {
    expect(offerExample(draftFromTemplate('second_half', 'x', '2026-12-01'))).toEqual({ count: 2, price: 150, before: 300, after: 225 });
  });
  test('a bundle of 3 for 400: 450, pays 400', () => {
    expect(offerExample(draftFromTemplate('bundle', 'x', '2026-12-01'))?.after).toBe(400);
  });
  test('an order of 1000, 100 off: pays 900', () => {
    expect(offerExample(draftFromTemplate('order', 'x', '2026-12-01'))).toEqual({ count: 1, price: 1000, before: 1000, after: 900 });
  });
  test('nothing while the values are not valid', () => {
    expect(offerExample(draft({ rule: { scope: { kind: 'tailoring' }, buyQty: 0, getQty: 1, getPercent: 100 } }))).toBeNull();
  });
});

describe('the row in the engine\'s shape and its name', () => {
  test('rowToOffer', () => {
    expect(rowToOffer({ id: 'o', name_ar: 'عرض', kind: 'buy_x_get_y', rule: { scope: { kind: 'all' }, buyQty: 2, getQty: 1, getPercent: 100 }, license_no: ' ' }))
      .toEqual({ id: 'o', name: 'عرض', kind: 'buy_x_get_y', scope: { kind: 'all' }, buyQty: 2, getQty: 1, getPercent: 100, licenseNo: null });
  });
  test('offerName falls back to Arabic', () => {
    expect(offerName({ name_ar: 'عرض', name_en: 'Offer', name_ur: null }, 'en')).toBe('Offer');
    expect(offerName({ name_ar: 'عرض', name_en: 'Offer', name_ur: null }, 'ur')).toBe('عرض');
  });
  test('describeKey', () => {
    expect(describeKey(draft())).toBe('buy_x_get_y_free');
    expect(describeKey(draftFromTemplate('second_half', 'x'))).toBe('buy_x_get_y_percent');
    expect(describeKey(draftFromTemplate('order', 'x'))).toBe('order_threshold_amount');
  });
});
