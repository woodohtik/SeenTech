import { describe, expect, it } from 'vitest';
import { CALLOUT, calloutsFit, calloutsHeight, stackCallouts } from './styleCalloutLayout';

// seen-thobe-tap-style-prefs-task.md, the update of 7 December: the chosen
// options' cards beside the thobe, each as near its point as the others allow.
const { cardH, gap } = CALLOUT;
const noOverlap = (tops: { top: number }[]) => tops.every((c, i) => i === 0 || c.top >= tops[i - 1].top + cardH + gap - 0.001);

describe('the cards on one side', () => {
  it('each sits at its point\'s height when there is room', () => {
    const out = stackCallouts([{ key: 'a', y: 100 }, { key: 'b', y: 300 }], 600);
    expect(out).toEqual([{ key: 'a', top: 100 - cardH / 2 }, { key: 'b', top: 300 - cardH / 2 }]);
  });

  it('top to bottom in the order of their points, whatever order they come in', () => {
    expect(stackCallouts([{ key: 'low', y: 400 }, { key: 'high', y: 50 }], 600).map((c) => c.key)).toEqual(['high', 'low']);
  });

  it('points close together: the cards queue under each other, none on another', () => {
    const out = stackCallouts([{ key: 'a', y: 92 }, { key: 'b', y: 94 }, { key: 'c', y: 112 }, { key: 'd', y: 140 }], 600);
    expect(noOverlap(out)).toBe(true);
    expect(out[0].top).toBe(92 - cardH / 2);
  });

  it('never above the top, never below the bottom: the last ones push the others up', () => {
    const out = stackCallouts([{ key: 'a', y: 4 }, { key: 'b', y: 590 }, { key: 'c', y: 596 }], 600);
    expect(out[0].top).toBe(0);
    expect(out[2].top).toBe(600 - cardH);
    expect(noOverlap(out)).toBe(true);
  });

  it('seven on a small thobe (all 13 chosen): still none on another, and the column says how tall it must be', () => {
    const ys = [94, 140, 214, 272, 452, 482, 760].map((y) => (y * 240) / 880);
    const height = Math.max(273, calloutsHeight(7));
    const out = stackCallouts(ys.map((y, i) => ({ key: String(i), y })), height);
    expect(calloutsHeight(7)).toBe(7 * cardH + 6 * gap);
    expect(noOverlap(out)).toBe(true);
    expect(out[0].top).toBeGreaterThanOrEqual(0);
    expect(out[6].top + cardH).toBeLessThanOrEqual(height + 0.001);
  });
});

describe('room for the cards', () => {
  it('beside the thobe only when each side has its column', () => {
    const need = 2 * (CALLOUT.sideMin + CALLOUT.gutter);
    expect(calloutsFit(640 + need, 640)).toBe(true);
    expect(calloutsFit(640 + need - 1, 640)).toBe(false);
    expect(calloutsFit(390, 390)).toBe(false);
  });
});
