import { describe, expect, it } from 'vitest';
import { SIZE_SYSTEMS, matrixMeters, matrixSummary, matrixTotal, sizesFor, withSizes } from './sizeMatrix';

// seen-open-verticals-task.md, wave 3 (item 3): a line's size matrix -- the
// quantity of each size; the total sets the pieces (the price) and, with the
// metres each size takes, the cloth.
const six = [
  { size: 'S', qty: 10, meters: 1.3 }, { size: 'M', qty: 20, meters: 1.4 }, { size: 'L', qty: 15, meters: 1.5 },
  { size: 'XL', qty: 8, meters: 1.6 }, { size: '2XL', qty: 4, meters: 1.7 }, { size: '3XL', qty: 3, meters: 1.8 },
];

describe('size systems', () => {
  it('letters, numbers, or the shop\'s own list', () => {
    expect(sizesFor({ system: 'letters' })).toEqual(SIZE_SYSTEMS.letters);
    expect(sizesFor({ system: 'numbers' })[0]).toBe('36');
    expect(sizesFor({ system: 'custom', custom: ['4', '6', ' 8 ', '', '6'] })).toEqual(['4', '6', '8']);
    expect(sizesFor(null)).toEqual(SIZE_SYSTEMS.letters);
  });
});

describe('a line of six sizes', () => {
  it('60 pieces in all', () => expect(matrixTotal(six)).toBe(60));
  it('the cloth: each size x its metres = 88.5 m', () => {
    // 13 + 28 + 22.5 + 12.8 + 6.8 + 5.4
    expect(matrixMeters(six)).toBe(88.5);
  });
  it('as one line of text', () => expect(matrixSummary(six)).toBe('S×10 · M×20 · L×15 · XL×8 · 2XL×4 · 3XL×3'));
  it('sizes with nothing are left out of the text and the totals', () => {
    expect(matrixSummary([{ size: 'S', qty: 0, meters: 1 }, { size: 'M', qty: 2, meters: 1 }])).toBe('M×2');
    expect(matrixTotal([{ size: 'S', qty: -3, meters: 1 }, { size: 'M', qty: 2.7, meters: 1 }])).toBe(2);
  });
  it("the shop's sizes, keeping what was typed, with each size's default metres", () => {
    expect(withSizes(['S', 'M', 'L'], [{ size: 'M', qty: 5, meters: 2 }], { S: 1.2, M: 1.4 })).toEqual([
      { size: 'S', qty: 0, meters: 1.2 }, { size: 'M', qty: 5, meters: 2 }, { size: 'L', qty: 0, meters: 0 },
    ]);
  });
});
