import { describe, expect, test } from 'vitest';
import cases from './offersEngineCases.json';
import { computeOffers, normalizeGarmentType, type Offer, type OfferLine, type OffersResult } from './offersEngine';
import { round2 } from './taxEngine';

// seen-promotional-offers-task.md, phase 1: one offers engine, one truth table.
// The database's copy (public.app_offers_apply) is tested on the same table.
type Case = { name: string; lines: OfferLine[]; offers: Offer[]; expected: OffersResult };
const all = cases as unknown as Case[];
const sum = (xs: number[]) => xs.reduce((s, x) => round2(s + x), 0);

describe('the offers truth table (src/shared/offersEngineCases.json)', () => {
  test('has the cases of the task', () => expect(all.length).toBeGreaterThanOrEqual(20));

  test.each(all.map((c) => [c.name, c] as const))('%s', (_n, c) => {
    expect(computeOffers(c.lines, c.offers)).toEqual(c.expected);
  });

  test.each(all.map((c) => [c.name, c] as const))('%s -- shares add up, no line reaches zero', (_n, c) => {
    const r = c.expected;
    expect(sum(r.lineDiscounts)).toBe(r.total);
    expect(sum(r.applied.map((a) => a.amount))).toBe(r.total);
    c.lines.forEach((l, i) => {
      const amount = round2(l.price * l.quantity);
      if (r.lineDiscounts[i] > 0) expect(round2(amount - r.lineDiscounts[i])).toBeGreaterThan(0);
    });
  });
});

describe('the task\'s own figures', () => {
  test('200 + 150 + 150 with «the third free»: the lines become 140, 105 and 105, the total 350', () => {
    const c = all.find((x) => x.name.startsWith('200 + 150 + 150'))!;
    const r = computeOffers(c.lines, c.offers);
    expect(c.lines.map((l, i) => round2(l.price - r.lineDiscounts[i]))).toEqual([140, 105, 105]);
    expect(round2(500 - r.total)).toBe(350);
  });
});

describe('normalizeGarmentType', () => {
  test.each([['عباية', 'عبايه'], ['  عَبَاية ', 'عبايه'], ['أثواب', 'اثواب'], ['Thobe ', 'thobe']])('%s -> %s', (a, b) => {
    expect(normalizeGarmentType(a)).toBe(b);
  });
});
