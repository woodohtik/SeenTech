import { describe, expect, it } from 'vitest';
import { CURTAIN_HEADINGS, computeCurtain, computeCurtainLayer, DEFAULT_CURTAIN_HEMS } from './curtainCalc';

// seen-open-verticals-task.md, wave 2 (item 3): the curtain calculator, checked
// against sums worked by hand. Hems: top 15, bottom 20, each side 5 (cm).
const hems = { top: 15, bottom: 20, side: 5 };

describe('a layer by drops (ordinary width)', () => {
  it('200 wide, 250 high, pleats x2.5, 140 cloth: 285 drop, 510 wide = 4 widths, 11.4 m', () => {
    // 250+15+20 = 285; 200x2.5+2x5 = 510; 510/140 = 3.64 -> 4; 4 x 2.85 = 11.4
    expect(computeCurtainLayer({ openingWidthCm: 200, heightCm: 250, fullness: 2.5, fabricWidthCm: 140, patternRepeatCm: 0 }, hems))
      .toEqual({ method: 'drops', cutDropCm: 285, totalWidthCm: 510, widths: 4, meters: 11.4 });
  });
  it('a 64 cm pattern repeat rounds each drop up to the repeat: 320 drop, 3 widths, 9.6 m', () => {
    // 285 -> 5 x 64 = 320; 200x2+10 = 410; 410/140 = 2.93 -> 3; 3 x 3.2 = 9.6
    expect(computeCurtainLayer({ openingWidthCm: 200, heightCm: 250, fullness: 2, fabricWidthCm: 140, patternRepeatCm: 64 }, hems))
      .toEqual({ method: 'drops', cutDropCm: 320, totalWidthCm: 410, widths: 3, meters: 9.6 });
  });
});

describe('wide cloth (2.8-3.2 m), cut along its width', () => {
  it('300 wide opening, 260 high, x2.5 on 300 cloth: the metres are the width after fullness, 7.6 m', () => {
    // drop 295 fits the 300 cloth; 300x2.5+10 = 760 -> 7.6 m, one width, no seams
    expect(computeCurtainLayer({ openingWidthCm: 300, heightCm: 260, fullness: 2.5, fabricWidthCm: 300, patternRepeatCm: 0 }, hems))
      .toEqual({ method: 'wide', cutDropCm: 295, totalWidthCm: 760, widths: 1, meters: 7.6 });
  });
  it('a drop taller than the cloth is cut by drops, even on wide cloth', () => {
    // 290+35 = 325 > 300: by drops; 200x2+10 = 410/300 -> 2 widths x 3.25 = 6.5
    expect(computeCurtainLayer({ openingWidthCm: 200, heightCm: 290, fullness: 2, fabricWidthCm: 300, patternRepeatCm: 0 }, hems)?.method).toBe('drops');
    expect(computeCurtainLayer({ openingWidthCm: 200, heightCm: 290, fullness: 2, fabricWidthCm: 300, patternRepeatCm: 0 }, hems)?.meters).toBe(6.5);
  });
});

describe('two layers: sheer and blackout', () => {
  it('each layer its own metres; the total is their sum', () => {
    // sheer x3 on 300 cloth: wide, 200x3+10 = 610 -> 6.1 m; blackout x2 on 140: 410/140 -> 3 x 2.85 = 8.55
    const r = computeCurtain({
      openingWidthCm: 200, heightCm: 250, hems,
      layers: [
        { heading: 'sheer', fullness: 3, fabricWidthCm: 300, patternRepeatCm: 0 },
        { heading: 'pleat', fullness: 2, fabricWidthCm: 140, patternRepeatCm: 0 },
      ],
    });
    expect(r.layers.map((l) => l?.meters)).toEqual([6.1, 8.55]);
    expect(r.totalMeters).toBe(14.65);
    expect(r.railMeters).toBe(2);
  });
});

describe('defaults', () => {
  it('each heading has its fullness: wave 2.2, pleats 2.5, rings 2, sheer 3', () => {
    expect(Object.fromEntries(CURTAIN_HEADINGS.map((h) => [h.key, h.fullness]))).toEqual({ wave: 2.2, pleat: 2.5, rings: 2, sheer: 3 });
  });
  it('hems by default: top 15, bottom 20, side 5', () => expect(DEFAULT_CURTAIN_HEMS).toEqual({ top: 15, bottom: 20, side: 5 }));
  it('nothing typed yet: no result', () => {
    expect(computeCurtainLayer({ openingWidthCm: 0, heightCm: 250, fullness: 2, fabricWidthCm: 140, patternRepeatCm: 0 }, hems)).toBeNull();
  });
});

import { curtainSummary } from './curtainCalc';

// The order details and the work card: what the calculator worked out.
describe('curtainSummary', () => {
  const t = (k: string, o?: any) => `${k}${o ? JSON.stringify(o) : ''}`;
  it('the opening, then each layer: widths, drop, metres', () => {
    const lines = curtainSummary(t, {
      openingWidthCm: 200, heightCm: 250, hems: { top: 15, bottom: 20, side: 5 },
      layers: [{ heading: 'pleat', fullness: 2.5, fabricWidthCm: 140, patternRepeatCm: 0 }],
    });
    expect(lines).toEqual([
      'orders.curtain.summary_opening{"w":200,"h":250}',
      'orders.curtain.summary_layer{"n":1,"heading":"orders.curtain.heading.pleat","fullness":2.5,"widths":4,"drop":285,"meters":11.4}',
    ]);
  });
  it('nothing worked out: nothing', () => expect(curtainSummary(t, null)).toEqual([]));
});
