import { describe, expect, it } from 'vitest';
import { CALLOUT, calloutsFit, calloutsHeight, gutterLine, stackCallouts } from './styleCalloutLayout';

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
  it('beside the thobe only when each side has its column and its arrow', () => {
    const need = 2 * (CALLOUT.sideMin + CALLOUT.gutter);
    expect(calloutsFit(640 + need, 640)).toBe(true);
    expect(calloutsFit(640 + need - 1, 640)).toBe(false);
    expect(calloutsFit(390, 390)).toBe(false);
    // The small thobe keeps a wider gap for its lines.
    expect(calloutsFit(240 + 2 * (CALLOUT.sideMin + CALLOUT.gutterSmall), 240, CALLOUT.gutterSmall)).toBe(true);
    expect(calloutsFit(240 + 2 * (CALLOUT.sideMin + CALLOUT.gutterSmall) - 1, 240, CALLOUT.gutterSmall)).toBe(false);
  });
});

describe('the line from the drawing\'s edge to a card', () => {
  it('runs from the point\'s height at the drawing to the card\'s middle, the arrow\'s tip at the card', () => {
    const right = gutterLine('R', 120, 200);
    expect(right.line).toBe(`M0,120 L${CALLOUT.gutter - 16},200 L${CALLOUT.gutter - 9},200`);
    expect(right.head).toBe(`M${CALLOUT.gutter - 1},200 l-8,-4.5 v9 Z`);
    const left = gutterLine('L', 120, 200);
    expect(left.line).toBe(`M${CALLOUT.gutter},120 L16,200 L9,200`);
    expect(left.head).toBe('M1,200 l8,-4.5 v9 Z');
    expect(gutterLine('R', 10, 20, 44).line).toBe('M0,10 L28,20 L35,20');
  });

  it('cards in the order of their points: no two lines cross', () => {
    const points = [92, 112, 236, 294, 356, 482].map((y) => y * 0.5);
    const tops = stackCallouts(points.map((y, i) => ({ key: String(i), y })), 500);
    // Both ends of every line are in the same order top to bottom.
    for (let i = 1; i < points.length; i++) {
      expect(points[i]).toBeGreaterThan(points[i - 1]);
      expect(tops[i].top).toBeGreaterThan(tops[i - 1].top);
    }
  });
});
