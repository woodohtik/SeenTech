import { describe, expect, it } from 'vitest';
import { stackCards, spreadPoints, rectsOverlap } from './figureLayout';
import { resolveMeasurementTemplate, type TemplateRow } from '../../constants/measurementTemplate';
import { thobeFieldAt } from './figurePositions';

// seen-measurement-templates-task.md, phase 4b: in the figure view no card
// lies on another, at any width, with the advanced ones open and five
// library measurements added; on a phone, no two numbers share their 44px.
const row = (field_key: string, sort: number): TemplateRow => ({
  field_key, kind: 'library', label_ar: null, label_en: null, label_ur: null, sort, tier: 'basic', column_side: 'end',
  required: false, hidden: false, customer_visible: false, archived: false, zone: null, max_cm: 200,
});
const template = resolveMeasurementTemplate(
  [row('shoulderDropRight', 17), row('armhole', 18), row('neckFront', 19), row('pocketDrop', 20), row('jabzorLength', 21)], 'thobe',
).filter((f) => f.slot > 0);

describe('stackCards', () => {
  it('cards near the same part are pushed apart by at least the gap, in the order of their parts', () => {
    const placed = stackCards([{ key: 'a', target: 100 }, { key: 'b', target: 104 }, { key: 'c', target: 300 }], 80, 8);
    expect(placed.map((p) => p.key)).toEqual(['a', 'b', 'c']);
    expect(placed[1].top - (placed[0].top + 80)).toBeGreaterThanOrEqual(8);
  });
  it('a card is as close to its part as the others allow (centred on it when free)', () => {
    expect(stackCards([{ key: 'a', target: 300 }], 80, 8)[0].top).toBe(260);
  });
  it('never above the top', () => {
    expect(stackCards([{ key: 'a', target: 10 }], 80, 8)[0].top).toBe(0);
  });
  for (const width of [320, 380]) {
    it(`the whole thobe template with five library measurements: no two cards overlap (drawing ${width}px)`, () => {
      const height = width * 2;
      for (const side of ['left', 'right'] as const) {
        const items = template
          .map((f) => ({ f, at: thobeFieldAt(f) }))
          .filter(({ at }) => at && (at.x < 200 ? 'left' : 'right') === side)
          .map(({ f, at }) => ({ key: f.key, target: (at!.y / 800) * height }));
        const placed = stackCards(items, 96, 8);
        const rects = placed.map((p) => ({ x: 0, y: p.top, w: 200, h: 96 }));
        for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) expect(rectsOverlap(rects[i], rects[j])).toBe(false);
      }
    });
  }
});

describe('spreadPoints', () => {
  it('numbers closer than their hit area are spread until none share it', () => {
    const scale = 360 / 400;
    const points = template.map((f) => ({ key: f.key, at: thobeFieldAt(f) })).filter((p) => p.at)
      .map((p) => ({ key: p.key, x: p.at!.x * scale, y: p.at!.y * scale }));
    const spread = spreadPoints(points, 44);
    for (let i = 0; i < spread.length; i++) {
      for (let j = i + 1; j < spread.length; j++) {
        const d = Math.hypot(spread[i].x - spread[j].x, spread[i].y - spread[j].y);
        expect(d, `${spread[i].key} / ${spread[j].key}`).toBeGreaterThanOrEqual(44 - 0.01);
      }
    }
  });
  it('numbers already apart do not move', () => {
    expect(spreadPoints([{ key: 'a', x: 0, y: 0 }, { key: 'b', x: 0, y: 100 }], 44)).toEqual([{ key: 'a', x: 0, y: 0 }, { key: 'b', x: 0, y: 100 }]);
  });
});
