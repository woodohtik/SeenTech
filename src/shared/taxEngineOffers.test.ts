import { describe, expect, test } from 'vitest';
import fs from 'node:fs';
import cases from './taxEngineOfferCases.json';
import { computeTaxDocument, round2, type TaxDocumentInput } from './taxEngine';
import { buildOffersSqlTests, OFFERS_SQL_TESTS } from '../../scripts/tax/gen-sql-test';

// seen-promotional-offers-task.md, phase 2: the tax engine with the offers'
// shares per line. Its own table (the 30 cases of taxEngineCases.json stay
// as they are), the same in the database (generated test).
type Case = { name: string; input: TaxDocumentInput; expected: ReturnType<typeof computeTaxDocument> };
const all = cases as unknown as Case[];
const sum = (xs: number[]) => xs.reduce((s, x) => round2(s + x), 0);

describe('the tax engine with offers (src/shared/taxEngineOfferCases.json)', () => {
  test.each(all.map((c) => [c.name, c] as const))('%s -- frozen figures', (_n, c) => {
    expect(computeTaxDocument(c.input)).toEqual(c.expected);
  });

  test.each(all.map((c) => [c.name, c] as const))('%s -- the document adds up', (_n, c) => {
    const d = c.expected;
    expect(sum(d.lines.map((l) => l.grossAfter))).toBe(d.total);
    expect(round2(d.subtotal + d.tax)).toBe(d.total);
    expect(round2(d.grossBeforeOffers! - d.offerDiscountGross! - d.discountGross)).toBe(d.total);
    expect(sum(d.lines.map((l) => l.offerDiscount ?? 0))).toBe(d.offerDiscount);
    for (const l of d.lines) expect(l.grossAfter).toBeGreaterThan(0);
  });

  test('the database\'s tests are generated from the tables (npx tsx scripts/tax/gen-sql-test.ts)', () => {
    for (const [file, body] of Object.entries(buildOffersSqlTests())) {
      expect(fs.readFileSync(file, 'utf-8').replace(/\r\n/g, '\n'), file).toBe(body);
    }
    expect(Object.keys(buildOffersSqlTests())).toEqual(OFFERS_SQL_TESTS);
  });
});
