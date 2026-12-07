import { describe, expect, it } from 'vitest';
import { BOARD_MIN_HEIGHT, boardFit, calloutSides, GRID, gridPages, gridRows, thobeFit, THOBE_MIN } from './measureLayout';

// seen-quick-start-and-no-scroll-order-task.md, phase 4: the piece's measurements in one screen.
describe('the measurements grid never leaves its box', () => {
  it('holds as many whole rows as its box, and at least one', () => {
    expect(gridRows(0)).toBe(0); // not measured yet
    expect(gridRows(GRID.rowH)).toBe(1);
    expect(gridRows(GRID.rowH * 3 + GRID.gap * 2)).toBe(3);
    expect(gridRows(GRID.rowH * 3 + GRID.gap * 2 - 1)).toBe(2);
    expect(gridRows(30)).toBe(1);
  });

  it('the thobe\'s nine in a three by three grid: one page, no switch', () => {
    const nine = Array.from({ length: 9 }, (_, i) => i);
    expect(gridPages(nine, 9)).toEqual([nine]);
  });

  it('a shop that turned on the seven more: «الأساسية» then «الإضافية», in the template\'s order', () => {
    const all = Array.from({ length: 16 }, (_, i) => i + 1);
    const pages = gridPages(all, 9);
    expect(pages.map((p) => p.length)).toEqual([9, 7]);
    expect(pages.flat()).toEqual(all);
  });

  it('a long template of the shop\'s own: more pages, every measurement on one of them', () => {
    const all = Array.from({ length: 31 }, (_, i) => i);
    const pages = gridPages(all, 8);
    expect(pages.map((p) => p.length)).toEqual([8, 8, 8, 7]);
    expect(pages.flat()).toEqual(all);
  });

  it('before the box is measured: one page', () => {
    expect(gridPages([1, 2, 3], 0)).toEqual([[1, 2, 3]]);
  });
});

describe('the thobe is as tall as its box', () => {
  it('nothing chosen: the box\'s height decides, the width when it is the narrower', () => {
    expect(thobeFit({ w: 700, h: 400 }, { L: 0, R: 0 })).toEqual({ width: 352, beside: false, gutter: 28 });
    expect(thobeFit({ w: 300, h: 600 }, { L: 0, R: 0 })).toMatchObject({ width: 300, beside: false });
  });

  it('the cards go beside it when both columns have room, with the wide gutter when it costs nothing', () => {
    expect(thobeFit({ w: 760, h: 400 }, { L: 2, R: 2 })).toEqual({ width: 352, beside: true, gutter: 44 });
  });

  it('a narrower box: the thobe gives way to the cards, down to its least width', () => {
    const fit = thobeFit({ w: 670, h: 400 }, { L: 2, R: 1 });
    expect(fit).toEqual({ width: 314, beside: true, gutter: 28 });
    expect(thobeFit({ w: THOBE_MIN + 355, h: 400 }, { L: 1, R: 1 }).beside).toBe(false);
    expect(thobeFit({ w: THOBE_MIN + 356, h: 400 }, { L: 1, R: 1 })).toMatchObject({ width: THOBE_MIN, beside: true });
  });

  it('more cards on a side than the box is tall: one line under the thobe instead', () => {
    // Six cards: 6 x 48 + 5 x 6 = 318.
    expect(thobeFit({ w: 900, h: 317 }, { L: 6, R: 0 }).beside).toBe(false);
    expect(thobeFit({ w: 900, h: 318 }, { L: 6, R: 0 }).beside).toBe(true);
  });

  it('with the line under it, the thobe gives the line its height -- unless the cards go beside', () => {
    expect(thobeFit({ w: 400, h: 450 }, { L: 2, R: 2 }, true)).toEqual({ width: 352, beside: false, gutter: 28 });
    expect(thobeFit({ w: 760, h: 400 }, { L: 2, R: 2 }, true)).toEqual({ width: 352, beside: true, gutter: 44 });
    // Seven cards on a side: 372px. A box 376 tall holds them, whatever the line would have taken.
    expect(thobeFit({ w: 672, h: 376 }, { L: 7, R: 6 }, true).beside).toBe(true);
  });

  it('counts the chosen options by the side their card goes to', () => {
    expect(calloutSides(['collarType', 'collarPadding', 'collarTip'])).toEqual({ L: 2, R: 1 });
    expect(calloutSides([])).toEqual({ L: 0, R: 0 });
  });
});

describe('the shop\'s «رسومي» view stays where its thobe fits', () => {
  it('needs the 640px thobe: 727px of height', () => {
    expect(boardFit({ w: 1300, h: BOARD_MIN_HEIGHT - 1 }, { L: 0, R: 0 })).toBeNull();
    expect(boardFit({ w: 1300, h: BOARD_MIN_HEIGHT }, { L: 0, R: 0 })).toEqual({ width: 640, beside: false });
    expect(boardFit({ w: 639, h: 900 }, { L: 0, R: 0 })).toBeNull();
  });

  it('grows with the box up to 800, the cards beside it when the 640px thobe still fits between them', () => {
    expect(boardFit({ w: 1300, h: 960 }, { L: 2, R: 2 })).toEqual({ width: 800, beside: true });
    expect(boardFit({ w: 1000, h: 800 }, { L: 2, R: 2 })).toEqual({ width: 644, beside: true });
    expect(boardFit({ w: 900, h: 800 }, { L: 2, R: 2 })).toEqual({ width: 704, beside: false });
  });
});
