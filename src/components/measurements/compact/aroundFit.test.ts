import { describe, expect, it } from 'vitest';
import { AROUND, aroundPlan } from './aroundFit';
import { CARD, FIT, lineHits, type ChipPlace, type Line, type PrefCard, type Rect } from './compactFit';
import { DRAWN } from './CompactDrawing';
import { thobeFieldAt } from '../figureGeometry';
import { STYLE_ANCHORS } from '../figureStyleZones';
import { resolveMeasurementTemplate, type TemplateRow } from '../../../constants/measurementTemplate';

// seen-piece-measure-fit-screen-task.md, phase 3-أ (the update of 8 December): «رسومي» on a computer has no
// preferences box. The cards are around the thobe the measurements are typed on, an arrow from each one's
// place to its card, and the measurements' boxes are placed after them: none on a card's dot, none over an
// arrow, none on another. Counted here at the five windows from 1024 up, with 9 and 16 measurements and
// 6 and 13 preferences (phase 4).

const row = (field_key: string, i: number): TemplateRow => ({
  field_key, kind: 'builtin', label_ar: null, label_en: null, label_ur: null, sort: 10 + i, tier: 'basic', column_side: i < 4 ? 'start' : 'end',
  required: false, hidden: false, customer_visible: false, archived: false, zone: null, max_cm: 200,
});
const entered = (rows: TemplateRow[]) => resolveMeasurementTemplate(rows, 'thobe').filter((f) => f.slot > 0).map((f) => ({ key: f.key, at: thobeFieldAt(f) }));
const NINE = entered([]);
const SIXTEEN = entered(['sleeveCuff', 'sleeveTopWidth', 'sleeveHem', 'cuffWidth', 'waist', 'bottomHem', 'neckFold'].map(row));
const pref = (key: string) => ({ key, ...STYLE_ANCHORS[key as keyof typeof STYLE_ANCHORS] });
const THIRTEEN = Object.keys(STYLE_ANCHORS).map(pref);
const SIX = ['collarType', 'collarPadding', 'pocketShape', 'closureType', 'cuffType', 'cuttingType'].map(pref);

// The measurements' stage at each window (the box is the page's width: no side column).
const STAGES: [string, number, number][] = [['1920x969', 1863, 726], ['1536x730', 1479, 487], ['1366x657', 1309, 422], ['1280x609', 1223, 374], ['1024x704', 967, 461]];

const chipRect = (c: ChipPlace): Rect => ({ x: c.x, y: c.y, w: FIT.chipW, h: FIT.chipH });
const cardRect = (c: PrefCard, w: number): Rect => ({ x: c.x, y: c.y, w, h: CARD.h });
const overlap = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const inside = (p: { x: number; y: number }, r: Rect) => p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h;
/** Every 3px along an arrow, from its dot to its card (phase 4's check). */
const along = (c: PrefCard) => [[c.at, c.bend], [c.bend, c.tip]].flatMap(([a, b]) => {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  return Array.from({ length: Math.floor(len / 3) + 1 }, (_, i) => ({ x: a.x + ((b.x - a.x) * i * 3) / (len || 1), y: a.y + ((b.y - a.y) * i * 3) / (len || 1) }));
});

describe('lineHits', () => {
  const box = { x: 100, y: 100, w: 96, h: 48 };
  it('a line through the box, and one that ends in it', () => {
    expect(lineHits(box, [{ x: 0, y: 120 }, { x: 300, y: 130 }])).toBe(true);
    expect(lineHits(box, [{ x: 150, y: 0 }, { x: 150, y: 110 }])).toBe(true);
  });
  it('a line beside it, and one that stops before it', () => {
    expect(lineHits(box, [{ x: 0, y: 90 }, { x: 300, y: 90 }])).toBe(false);
    expect(lineHits(box, [{ x: 0, y: 120 }, { x: 90, y: 120 }])).toBe(false);
  });
  it('the room kept around the box counts as the box', () => {
    const near: Line = [{ x: 0, y: 97 }, { x: 300, y: 97 }];
    expect(lineHits(box, near)).toBe(false);
    expect(lineHits(box, near, 4)).toBe(true);
  });
});

describe('aroundPlan («رسومي» on a computer: the preferences around the measurements\' thobe)', () => {
  for (const [name, w, h] of STAGES) {
    for (const [count, items] of [[9, NINE], [16, SIXTEEN]] as const) {
      for (const [chosen, prefs] of [[6, SIX], [13, THIRTEEN]] as const) {
        it(`${name}, ${count} measurements, ${chosen} preferences: in the stage, no box on a card, on a dot, over an arrow or on another`, () => {
          const plan = aroundPlan(w, h, DRAWN.thobe, items, prefs)!;
          expect(plan).toBeTruthy();
          const stage = { x: 0, y: 0, w, h };
          // Every measurement has its box, on one page or over several.
          expect(plan.pages.flat().map((c) => c.key)).toEqual(items.map((i) => i.key));
          expect(plan.cards.length + plan.hidden).toBe(chosen);
          for (const card of plan.cards) {
            expect(card.x).toBeGreaterThanOrEqual(0);
            expect(card.x + plan.card).toBeLessThanOrEqual(w);
            expect(card.y).toBeGreaterThanOrEqual(0);
            expect(card.y + CARD.h).toBeLessThanOrEqual(h);
            // A card is outside the measurements' zone, 22px from it.
            expect(card.side === 'R' ? card.x : plan.zone.left - card.x - plan.card).toBeCloseTo(card.side === 'R' ? plan.zone.right + AROUND.gap : AROUND.gap, 5);
          }
          plan.cards.forEach((a, i) => plan.cards.slice(i + 1).forEach((b) => expect(overlap(cardRect(a, plan.card), cardRect(b, plan.card)), `${a.key} on ${b.key}`).toBe(false)));
          for (const page of plan.pages) {
            const boxes = page.map(chipRect);
            boxes.forEach((b, i) => {
              expect(b.x).toBeGreaterThan(plan.zone.left);
              expect(b.x + b.w).toBeLessThan(plan.zone.right);
              expect(overlap(b, stage) && b.y >= 0 && b.y + b.h <= h, `box ${page[i].key} in the stage`).toBe(true);
              boxes.slice(i + 1).forEach((o) => expect(overlap(b, o), `box ${page[i].key} on another`).toBe(false));
              for (const card of plan.cards) {
                expect(overlap(b, cardRect(card, plan.card)), `box ${page[i].key} on the card ${card.key}`).toBe(false);
                expect(inside(card.at, b), `box ${page[i].key} on the dot of ${card.key}`).toBe(false);
                expect(along(card).some((p) => inside(p, b)), `the arrow of ${card.key} under the box ${page[i].key}`).toBe(false);
              }
            });
          }
        });
      }
    }
  }

  it('the thobe is as tall as the stage, in the middle, with the two columns on the zone\'s two sides', () => {
    const plan = aroundPlan(1309, 422, DRAWN.thobe, NINE, SIX)!;
    expect(plan.art.h).toBeCloseTo(422, 5);
    expect(plan.art.x + plan.art.w / 2).toBeCloseTo(1309 / 2, 5);
    // The zone starts at the thobe with 0.6 of a box on each side.
    expect(plan.zone.right - plan.zone.left).toBeCloseTo(plan.art.w + 2 * FIT.chipW * 0.6, 5);
    expect(plan.cards.filter((c) => c.side === 'R').every((c) => c.x === plan.zone.right + AROUND.gap)).toBe(true);
    expect(plan.cards.filter((c) => c.side === 'L').every((c) => c.x + plan.card === plan.zone.left - AROUND.gap)).toBe(true);
  });

  it('each arrow starts at its preference\'s place on the thobe and ends level on its card\'s edge, 16px of it straight', () => {
    const plan = aroundPlan(1309, 422, DRAWN.thobe, NINE, THIRTEEN)!;
    for (const c of plan.cards) {
      const a = STYLE_ANCHORS[c.key as keyof typeof STYLE_ANCHORS];
      expect(c.at.x).toBeCloseTo(plan.art.x + (a.x - DRAWN.thobe.x) * plan.scale, 5);
      expect(c.at.y).toBeCloseTo(plan.art.y + (a.y - DRAWN.thobe.y) * plan.scale, 5);
      expect(c.tip).toEqual({ x: c.side === 'R' ? c.x : c.x + plan.card, y: c.y + CARD.h / 2 });
      expect(c.bend).toEqual({ x: c.tip.x + (c.side === 'R' ? -CARD.level : CARD.level), y: c.tip.y });
    }
  });

  it('the cards of a side are in the order of their places on the thobe', () => {
    const plan = aroundPlan(1479, 487, DRAWN.thobe, NINE, THIRTEEN)!;
    for (const side of ['L', 'R'] as const) {
      const column = plan.cards.filter((c) => c.side === side);
      expect(column.map((c) => c.key)).toEqual([...column].sort((a, b) => a.at.y - b.at.y).map((c) => c.key));
      column.slice(1).forEach((c, i) => expect(c.y).toBeGreaterThanOrEqual(column[i].y + CARD.h + CARD.gap));
    }
  });

  it('no place beside the thobe: the zone widens a step; still none: the measurements are shown nine, then seven', () => {
    const narrow = aroundPlan(1309, 422, DRAWN.thobe, NINE, SIX)!;
    const wider = aroundPlan(1479, 487, DRAWN.thobe, SIXTEEN, THIRTEEN)!;
    expect(wider.pages).toHaveLength(1);
    expect((wider.zone.right - wider.zone.left - wider.art.w) / (2 * FIT.chipW)).toBeGreaterThan((narrow.zone.right - narrow.zone.left - narrow.art.w) / (2 * FIT.chipW));
    // Never wider than the last step: a crowded thobe is not spread over the whole stage.
    const crowded = aroundPlan(1223, 374, DRAWN.thobe, SIXTEEN, THIRTEEN)!;
    expect(crowded.zone.right - crowded.zone.left).toBeLessThanOrEqual(crowded.art.w + 2 * FIT.chipW * 1.8 + 0.001);
    expect(crowded.pages.map((p) => p.length)).toEqual([9, 7]);
  });

  it('with nothing chosen there are no cards, and the measurements keep to the same zone (it does not jump at the first choice)', () => {
    const none = aroundPlan(1309, 422, DRAWN.thobe, NINE, [])!;
    const one = aroundPlan(1309, 422, DRAWN.thobe, NINE, [pref('cuttingType')])!;
    expect(none.cards).toEqual([]);
    expect(none.art).toEqual(one.art);
    expect(none.zone).toEqual(one.zone);
  });

  it('a stage too short for a side\'s cards: the rest is counted, and the button that opens them has that column\'s last line', () => {
    const plan = aroundPlan(1309, 200, DRAWN.thobe, NINE, THIRTEEN)!;
    expect(plan.hidden).toBeGreaterThan(0);
    expect(plan.cards.length + plan.hidden).toBe(13);
    expect(plan.more).toEqual({ x: plan.zone.right + AROUND.gap, y: 200 - CARD.h });
    for (const c of plan.cards.filter((card) => card.side === 'R')) expect(c.y + CARD.h).toBeLessThanOrEqual(200 - CARD.h);
  });

  it('a stage with no room for the two columns and a box between them: no plan (the page falls back to the plain thobe)', () => {
    expect(aroundPlan(360, 300, DRAWN.thobe, NINE, SIX)).toBeNull();
  });

  // seen-pref-shape-cards-task.md, phase 2: a card is 150px wide so its drawing takes nothing from its name, and
  // narrows a step at a time to 118 before the thobe is drawn smaller or the measurements are shown fewer at a time.
  describe('the width of a card', () => {
    /** The thobe's scale and the measurements at a time with the narrowest card: what a wider card may not make worse. */
    const narrowest = (w: number, h: number, count: number, chosen: number) => ({
      scale: Math.min(h / DRAWN.thobe.h, (w - 2 * (CARD.min + AROUND.gap)) / DRAWN.thobe.w),
      // Sixteen with thirteen preferences at 1280x609 are nine and seven with any card (the test above); every other stage holds them all.
      size: count === 16 && chosen === 13 && w === 1223 ? 9 : count,
    });

    it('is 150 where the stage has the room, and 118 at the least', () => {
      expect(CARD.w).toBe(150);
      expect(CARD.min).toBe(118);
      expect(aroundPlan(1863, 726, DRAWN.thobe, NINE, THIRTEEN)!.card).toBe(150);
      expect(aroundPlan(1309, 422, DRAWN.thobe, NINE, SIX)!.card).toBe(150);
    });

    for (const [name, w, h] of STAGES) {
      for (const [count, items] of [[9, NINE], [16, SIXTEEN]] as const) {
        for (const [chosen, prefs] of [[6, SIX], [13, THIRTEEN]] as const) {
          it(`${name}, ${count} measurements, ${chosen} preferences: between 118 and 150, the thobe no smaller and the measurements no fewer at a time than with 118`, () => {
            const plan = aroundPlan(w, h, DRAWN.thobe, items, prefs)!;
            const least = narrowest(w, h, count, chosen);
            expect(plan.card).toBeGreaterThanOrEqual(CARD.min);
            expect(plan.card).toBeLessThanOrEqual(CARD.w);
            expect(plan.scale).toBeCloseTo(least.scale, 6);
            expect(plan.size).toBe(least.size);
          });
        }
      }
    }

    it('a stage whose width is what holds the thobe: the card stays 118, the thobe is not drawn smaller for it', () => {
      const plan = aroundPlan(700, 600, DRAWN.thobe, NINE, SIX)!;
      expect(plan.card).toBe(118);
      expect(plan.scale).toBeCloseTo((700 - 2 * (118 + AROUND.gap)) / DRAWN.thobe.w, 6);
    });

    it('narrows by steps: a stage with room for more than 118 and less than 150 gives a width between them', () => {
      const widths = new Set<number>();
      for (let w = 760; w <= 1100; w += 4) { const plan = aroundPlan(w, 380, DRAWN.thobe, NINE, THIRTEEN); if (plan) widths.add(plan.card); }
      expect(Math.min(...widths)).toBe(118);
      expect(Math.max(...widths)).toBe(150);
      expect([...widths].some((x) => x > 118 && x < 150)).toBe(true);
      // The steps, and nothing between them.
      for (const x of widths) expect([150, 142, 134, 126, 118]).toContain(x);
    });

    it('the cards, their arrows and the button for the rest are placed by the width the plan gives', () => {
      const plan = aroundPlan(1309, 200, DRAWN.thobe, NINE, THIRTEEN)!;
      expect(plan.more).toEqual({ x: plan.zone.right + AROUND.gap, y: 200 - CARD.h });
      for (const c of plan.cards.filter((card) => card.side === 'L')) {
        expect(c.x).toBeCloseTo(plan.zone.left - AROUND.gap - plan.card, 5);
        expect(c.tip.x).toBeCloseTo(c.x + plan.card, 5);
      }
    });
  });
});
