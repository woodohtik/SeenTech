import { describe, expect, it } from 'vitest';
import { STYLE_PARTS } from '../../constants/styleOptions';
import { flattenPath, markRects, PART_VIEWBOX, partOfGroup, STYLE_ANCHORS, STYLE_ZONES, zoneAt } from './figureStyleZones';

// seen-thobe-tap-style-prefs-task.md, phase 6 item 1.
describe('the thobe\'s five areas', () => {
  it('every part of the preferences has an area and a mark inside the 880x1000 canvas', () => {
    expect(STYLE_ZONES.map((z) => z.part).sort()).toEqual(STYLE_PARTS.map((p) => p.key).sort());
    for (const z of STYLE_ZONES) {
      expect(z.mark.x).toBeGreaterThan(0); expect(z.mark.x).toBeLessThan(880);
      expect(z.mark.y).toBeGreaterThan(0); expect(z.mark.y).toBeLessThan(1000);
      for (const s of z.shapes) {
        const pts = s.kind === 'rect' ? [{ x: s.x, y: s.y }, { x: s.x + s.w, y: s.y + s.h }] : flattenPath(s.d);
        for (const p of pts) { expect(p.x).toBeGreaterThanOrEqual(0); expect(p.x).toBeLessThanOrEqual(880); expect(p.y).toBeGreaterThanOrEqual(0); expect(p.y).toBeLessThanOrEqual(1000); }
      }
    }
  });

  it.each([
    ['neck', 440, 100], ['chest', 528, 244], ['closure', 440, 300], ['sleeve', 150, 400], ['sleeve', 330, 180], ['cutting', 500, 800],
  ] as const)('%s is pressed at %i,%i', (part, x, y) => {
    expect(zoneAt(x, y)).toBe(part);
  });

  it('outside the thobe nothing is pressed', () => {
    expect(zoneAt(20, 980)).toBeNull();
  });

  it('the marks\' squares scale with the drawing, 44px each', () => {
    expect(markRects(440, ['neck'])).toEqual([{ x: 261, y: 33, w: 44, h: 44 }]);
  });
});

// The update of 7 December: each chosen option has its card beside the thobe and an arrow from its place.
describe("each group's place on the thobe", () => {
  const groups = STYLE_PARTS.flatMap((p) => p.groups);

  it('every one of the 13 groups has a point, inside the area of its own part', () => {
    expect(Object.keys(STYLE_ANCHORS).sort()).toEqual([...groups].sort());
    for (const g of groups) {
      const a = STYLE_ANCHORS[g];
      expect(zoneAt(a.x, a.y), g).toBe(partOfGroup(g));
    }
  });

  it("the sides are the founder's: six on the drawing's left, seven on its right", () => {
    const side = (s: 'L' | 'R') => groups.filter((g) => STYLE_ANCHORS[g].side === s).sort();
    expect(side('L')).toEqual(['chestStyle', 'closureType', 'closureVisibility', 'collarPadding', 'collarType', 'cuffStyle']);
    expect(side('R')).toEqual(['collarTip', 'cuffType', 'cuttingType', 'jabzorShape', 'pocketShape', 'pocketType', 'shoulderStyle']);
  });

  it('no two on a side are at the same height (their lines leave the drawing apart)', () => {
    for (const s of ['L', 'R'] as const) {
      const ys = groups.filter((g) => STYLE_ANCHORS[g].side === s).map((g) => STYLE_ANCHORS[g].y);
      expect(new Set(ys).size).toBe(ys.length);
    }
  });

  it("each part's close-up is a box inside the canvas that holds the part's points", () => {
    for (const p of STYLE_PARTS) {
      const [x, y, w, h] = PART_VIEWBOX[p.key as keyof typeof PART_VIEWBOX].split(' ').map(Number);
      expect(x).toBeGreaterThanOrEqual(0); expect(x + w).toBeLessThanOrEqual(880);
      expect(y).toBeGreaterThanOrEqual(0); expect(y + h).toBeLessThanOrEqual(1000);
      for (const g of p.groups) {
        const a = STYLE_ANCHORS[g];
        // The sleeve's close-up is the drawing's left sleeve; the right cuff's point mirrors it.
        const ax = p.key === 'sleeve' && a.x > 440 ? 880 - a.x : a.x;
        expect(ax, g).toBeGreaterThanOrEqual(x); expect(ax, g).toBeLessThanOrEqual(x + w);
        expect(a.y, g).toBeGreaterThanOrEqual(y); expect(a.y, g).toBeLessThanOrEqual(y + h);
      }
    }
  });
});
