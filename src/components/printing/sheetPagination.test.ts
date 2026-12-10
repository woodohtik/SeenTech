import { describe, expect, it } from 'vitest';
import { paginateBlocks } from './sheetPagination';

// seen-order-sheet-untaxed-invoice-task.md, phase 1: a block never splits;
// what does not fit goes whole to the next page.
const b = (id: string, height: number) => ({ id, height });

describe('paginateBlocks', () => {
  it('blocks that fit exactly stay on one page', () => {
    // 1000 page, 100 reserved for the head: 900 left, filled exactly.
    expect(paginateBlocks([b('a', 300), b('b', 300), b('c', 300)], 1000, 100, 150)).toEqual([['a', 'b', 'c']]);
  });

  it('one pixel more moves the whole block to the next page', () => {
    expect(paginateBlocks([b('a', 300), b('b', 300), b('c', 301)], 1000, 100, 150)).toEqual([['a', 'b'], ['c']]);
  });

  it('a block taller than a page gets a page of its own, and the next block a new page', () => {
    expect(paginateBlocks([b('a', 200), b('tall', 1400), b('c', 100)], 1000, 100, 150)).toEqual([['a'], ['tall'], ['c']]);
  });

  it('a tall block first is not preceded by an empty page', () => {
    expect(paginateBlocks([b('tall', 1400), b('c', 100)], 1000, 100, 150)).toEqual([['tall'], ['c']]);
  });

  it('three pages: the next pages keep room for their own shorter head', () => {
    const blocks = Array.from({ length: 10 }, (_, i) => b(`g${i}`, 280));
    // first page: 900 left -> 3 blocks (840); next pages: 850 left -> 3 blocks each; the tenth on a fourth.
    const pages = paginateBlocks(blocks.slice(0, 9), 1000, 100, 150);
    expect(pages).toEqual([['g0', 'g1', 'g2'], ['g3', 'g4', 'g5'], ['g6', 'g7', 'g8']]);
    expect(paginateBlocks(blocks, 1000, 100, 150)).toHaveLength(4);
  });

  it('the continuation head decides what fits on the next pages, not the first one', () => {
    // 1000 page; first head 100 (900 left), next head 400 (600 left).
    expect(paginateBlocks([b('a', 500), b('b', 500), b('c', 500)], 1000, 100, 400)).toEqual([['a'], ['b'], ['c']]);
    expect(paginateBlocks([b('a', 500), b('b', 300), b('c', 300)], 1000, 100, 400)).toEqual([['a', 'b'], ['c']]);
  });

  it('no blocks: one page with its head only', () => {
    expect(paginateBlocks([], 1000, 100, 150)).toEqual([[]]);
  });

  it('every block is placed once, in order', () => {
    const blocks = [40, 700, 20, 900, 15, 300, 300, 300].map((h, i) => b(`x${i}`, h));
    const pages = paginateBlocks(blocks, 1123, 200, 150);
    expect(pages.flat()).toEqual(blocks.map((x) => x.id));
    for (const page of pages) expect(page.length).toBeGreaterThan(0);
  });
});
