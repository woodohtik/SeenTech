import { describe, expect, it } from 'vitest';
import { stackCards, spreadPoints, rectsOverlap, placeChips, chipSize, CHIP_GAP } from './figureLayout';
import { resolveMeasurementTemplate, fieldLabel, type TemplateRow } from '../../constants/measurementTemplate';
import { THOBE_VIEW, thobeFieldGeometry, thobeFieldAt } from './figureGeometry';
import ar from '../../i18n/locales/ar.json';

// seen-figure-template-thobe-redesign-task.md, phase 6: the boxes on the
// thobe never lie on one another (or closer than 6px), at 640, 720 and 800,
// with all 16 and five library measurements; the same result every time;
// on a phone, no two numbers share their 44px.
const row = (field_key: string, sort: number): TemplateRow => ({
  field_key, kind: 'library', label_ar: null, label_en: null, label_ur: null, sort, tier: 'basic', column_side: 'end',
  required: false, hidden: false, customer_visible: false, archived: false, zone: null, max_cm: 200,
});
const lookup = (key: string) => key.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), ar);
const t = ((key: string) => (typeof lookup(key) === 'string' ? lookup(key) : key)) as never;
const builtins = resolveMeasurementTemplate([], 'thobe').filter((f) => f.slot > 0);
const withLibrary = resolveMeasurementTemplate(
  [row('shoulderDropRight', 17), row('armhole', 18), row('neckFront', 19), row('pocketDrop', 20), row('jabzorLength', 21)], 'thobe',
).filter((f) => f.slot > 0);

const itemsAt = (template: typeof builtins, width: number) => {
  const scale = width / THOBE_VIEW.w;
  return template.map((f) => {
    const g = thobeFieldGeometry(f)!;
    const size = chipSize(fieldLabel(f, t, 'ar'));
    return { key: f.key, x: g.at.x * scale, y: g.at.y * scale, w: size.w, h: size.h, priority: f.kind === 'builtin' ? (f.tier === 'basic' ? 0 : 1) : 2 };
  });
};
const noneTooClose = (placed: { x: number; y: number; w: number; h: number; key: string }[]) => {
  for (let i = 0; i < placed.length; i++) {
    for (let j = i + 1; j < placed.length; j++) {
      const a = placed[i]; const b = placed[j];
      const ra = { x: a.x - a.w / 2 - CHIP_GAP / 2, y: a.y - a.h / 2 - CHIP_GAP / 2, w: a.w + CHIP_GAP, h: a.h + CHIP_GAP };
      const rb = { x: b.x - b.w / 2 - CHIP_GAP / 2, y: b.y - b.h / 2 - CHIP_GAP / 2, w: b.w + CHIP_GAP, h: b.h + CHIP_GAP };
      expect(rectsOverlap(ra, rb), `${a.key} / ${b.key}`).toBe(false);
    }
  }
};

describe('chipSize', () => {
  it('104 to 150 wide by the name, never cut: a longer name takes a second line', () => {
    expect(chipSize('الطول').w).toBe(104);
    expect(chipSize('وسع الرقبة قلاب').w).toBeLessThanOrEqual(150);
    const long = chipSize('طول الكم من الكتف حتى نهاية الكبك');
    expect(long.w).toBe(150);
    expect(long.h).toBeGreaterThan(chipSize('الطول').h);
  });
});

describe('placeChips', () => {
  for (const width of [640, 720, 800]) {
    it(`the 16 at ${width}px: none on another, each inside the canvas`, () => {
      const placed = placeChips(itemsAt(builtins, width), { w: width, h: width * (THOBE_VIEW.h / THOBE_VIEW.w) });
      noneTooClose(placed);
      for (const c of placed) {
        expect(c.x - c.w / 2, c.key).toBeGreaterThanOrEqual(0);
        expect(c.x + c.w / 2, c.key).toBeLessThanOrEqual(width);
      }
    });
    it(`with five from the library at ${width}px: none on another; a box moved more than 12px gets its lead`, () => {
      const placed = placeChips(itemsAt(withLibrary, width), { w: width, h: width * (THOBE_VIEW.h / THOBE_VIEW.w) });
      noneTooClose(placed);
      for (const c of placed) expect(c.lead).toBe(Math.hypot(c.x - c.fromX, c.y - c.fromY) > 12);
    });
  }
  it('the basic ones stay where the table puts them; the library\'s move first', () => {
    const items = [
      { key: 'basic', x: 100, y: 100, w: 104, h: 54, priority: 0 },
      { key: 'lib', x: 110, y: 104, w: 104, h: 54, priority: 2 },
    ];
    const placed = placeChips(items, { w: 400, h: 400 });
    expect(placed.find((c) => c.key === 'basic')).toMatchObject({ x: 100, y: 100, lead: false });
    expect(placed.find((c) => c.key === 'lib')!.lead).toBe(true);
  });
  it('the same result for the same input', () => {
    const a = placeChips(itemsAt(withLibrary, 700), { w: 700, h: 795 });
    const b = placeChips(itemsAt(withLibrary, 700), { w: 700, h: 795 });
    expect(a).toEqual(b);
  });
});

describe('stackCards (the dress, until its own task)', () => {
  it('cards near the same part are pushed apart by at least the gap, in the order of their parts', () => {
    const placed = stackCards([{ key: 'a', target: 100 }, { key: 'b', target: 104 }, { key: 'c', target: 300 }], 80, 8);
    expect(placed.map((p) => p.key)).toEqual(['a', 'b', 'c']);
    expect(placed[1].top - (placed[0].top + 80)).toBeGreaterThanOrEqual(8);
  });
  it('never above the top', () => {
    expect(stackCards([{ key: 'a', target: 10 }], 80, 8)[0].top).toBe(0);
  });
});

describe('spreadPoints (a phone)', () => {
  for (const width of [320, 390, 430]) {
    it(`numbers on the new thobe at ${width}px: none within 44px of another`, () => {
      const scale = Math.min(width, 420) / THOBE_VIEW.w;
      const points = withLibrary.map((f) => ({ key: f.key, at: thobeFieldAt(f) })).filter((q) => q.at)
        .map((q) => ({ key: q.key, x: q.at!.x * scale, y: q.at!.y * scale }));
      const spread = spreadPoints(points, 44);
      for (let i = 0; i < spread.length; i++) {
        for (let j = i + 1; j < spread.length; j++) {
          const d = Math.hypot(spread[i].x - spread[j].x, spread[i].y - spread[j].y);
          expect(d, `${spread[i].key} / ${spread[j].key}`).toBeGreaterThanOrEqual(44 - 0.01);
        }
      }
    });
  }
  it('numbers already apart do not move', () => {
    expect(spreadPoints([{ key: 'a', x: 0, y: 0 }, { key: 'b', x: 0, y: 100 }], 44)).toEqual([{ key: 'a', x: 0, y: 0 }, { key: 'b', x: 0, y: 100 }]);
  });
});
