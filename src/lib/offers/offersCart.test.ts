import { describe, expect, test } from 'vitest';
import { cartOffers, orderOfferLines, posOfferLines } from './offersCart';
import type { Offer, OfferLine } from '../../shared/offersEngine';

// seen-promotional-offers-task.md, phase 7: the offers on a cart in the browser.
const third: Offer = { id: 'o1', name: 'فصّل ثوبين والثالث مجاناً', kind: 'buy_x_get_y', scope: { kind: 'tailoring' }, buyQty: 2, getQty: 1, getPercent: 100 };
const thobes = (n: number): OfferLine[] => [{ kind: 'tailoring', price: 150, quantity: n, garmentType: 'ثوب' }];

describe('cartOffers', () => {
  test('3 thobes: the third free', () => {
    const r = cartOffers(thobes(3), [third], new Set());
    expect(r.total).toBe(150);
    expect(r.lineDiscounts).toEqual([150]);
    expect(r.nudges).toEqual([]);
  });
  test('«بدون عرض»: nothing off, and the removed offer says what it would have taken', () => {
    const r = cartOffers(thobes(3), [third], new Set(['o1']));
    expect(r.total).toBe(0);
    expect(r.applied).toEqual([]);
    expect(r.removed.map((a) => [a.id, a.amount])).toEqual([['o1', 150]]);
  });
  test('2 thobes: «add a piece and the third is free»', () => {
    expect(cartOffers(thobes(2), [third], new Set()).nudges).toEqual([{ id: 'o1', name: third.name }]);
  });
  test('1 thobe: no nudge yet (two more needed)', () => {
    expect(cartOffers(thobes(1), [third], new Set()).nudges).toEqual([]);
  });
  test('no offers: zero shares, one per line', () => {
    expect(cartOffers(thobes(3), [], new Set()).lineDiscounts).toEqual([0]);
  });
});

describe('the lines as the server builds them', () => {
  test('the till: a bespoke line is tailoring, a catalogue service a service, a product with its category', () => {
    const lines = posOfferLines(
      [{ type: 'custom', price: 150, quantity: 1, garmentType: 'ثوب' }, { type: 'ready_made', itemId: 's', price: 20, quantity: 1 }, { type: 'ready_made', itemId: 'p', price: 30, quantity: 2 }],
      [{ id: 's', is_service: true }, { id: 'p', category_key: 'ghutra' }], { priceLevel: 'retail' });
    expect(lines.map((l) => [l.kind, l.categoryKey ?? null, l.wholesale])).toEqual([['tailoring', null, false], ['service', null, false], ['product', 'ghutra', false]]);
  });
  test('a wholesale customer: every line marked, so no offer applies', () => {
    expect(orderOfferLines([{ garmentType: 'ثوب', price: 150, quantity: 3 }], { price_level: 'wholesale' })[0].wholesale).toBe(true);
    expect(cartOffers(orderOfferLines([{ garmentType: 'ثوب', price: 150, quantity: 3 }], { price_level: 'wholesale' }), [third], new Set()).total).toBe(0);
  });
});
