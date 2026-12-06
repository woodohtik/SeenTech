import { describe, expect, it } from 'vitest';
import { STYLE_PARTS } from '../../constants/styleOptions';
import { flattenPath, markRects, STYLE_ZONES, zoneAt } from './figureStyleZones';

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
