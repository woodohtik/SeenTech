import { describe, expect, it } from 'vitest';
import { calloutSides, thobeFit, THOBE_MIN } from './measureLayout';

// The piece's own small thobe (seen-piece-measure-views-restore-task.md): the measurements themselves are the shop's views.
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
