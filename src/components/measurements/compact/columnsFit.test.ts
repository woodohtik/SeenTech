import { describe, expect, it } from 'vitest';
import { COLUMNS, columnsPlan, stackColumn } from './columnsFit';
import { CARD, FIT, type ChipPlace, type Rect } from './compactFit';
import { DRAWN } from './CompactDrawing';
import { figurePlan } from './CompactFigure';
import { thobeFieldAt } from '../figureGeometry';
import { STYLE_ANCHORS } from '../figureStyleZones';
import { resolveMeasurementTemplate, type TemplateRow } from '../../../constants/measurementTemplate';

// seen-full-live-test-2026-12-13-task.md, ت3: on the founder's screen (1568x706) the «رسومي» boxes sat on the
// thobe and on one another, and the sides were empty. Now: [cards] [measurements] [the thobe] [measurements]
// [cards], the thobe as tall as the stage, a dashed line from each point to its box.

const row = (field_key: string, i: number): TemplateRow => ({
  field_key, kind: 'builtin', label_ar: null, label_en: null, label_ur: null, sort: 10 + i, tier: 'basic', column_side: i < 4 ? 'start' : 'end',
  required: false, hidden: false, customer_visible: false, archived: false, zone: null, max_cm: 200,
});
const NINE_T = resolveMeasurementTemplate([], 'thobe');
const SIXTEEN_T = resolveMeasurementTemplate(['sleeveCuff', 'sleeveTopWidth', 'sleeveHem', 'cuffWidth', 'waist', 'bottomHem', 'neckFold'].map(row), 'thobe');
const entered = (t: typeof NINE_T) => t.filter((f) => f.slot > 0).map((f) => ({ key: f.key, at: thobeFieldAt(f) }));
const pref = (key: string) => ({ key, ...STYLE_ANCHORS[key as keyof typeof STYLE_ANCHORS] });
const SIX = ['collarType', 'collarPadding', 'pocketShape', 'closureType', 'cuffType', 'cuttingType'].map(pref);
const THIRTEEN = Object.keys(STYLE_ANCHORS).map(pref);

// The founder's stage at 1568x706 (measured on staging), and the five windows of the earlier task.
const STAGES: [string, number, number][] = [['1568x706', 1432, 494], ['1920x969', 1863, 726], ['1536x730', 1479, 487], ['1366x657', 1309, 422], ['1280x609', 1223, 374], ['1024x704', 967, 461]];

const chip = (c: ChipPlace): Rect => ({ x: c.x, y: c.y, w: FIT.chipW, h: FIT.chipH });
const overlap = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('stackColumn', () => {
  it('each box at its own height when there is room', () => {
    expect(stackColumn([100, 300], 500)).toEqual([100 - FIT.chipH / 2, 300 - FIT.chipH / 2]);
  });
  it('boxes wanted at the same height are put one under the other, in order, and back up from the bottom', () => {
    const tops = stackColumn([480, 480, 480], 500)!;
    expect(tops[2] + FIT.chipH).toBeLessThanOrEqual(499);
    expect(tops[1] + FIT.chipH + FIT.chipGap).toBeLessThanOrEqual(tops[2]);
    expect(tops[0] + FIT.chipH + FIT.chipGap).toBeLessThanOrEqual(tops[1]);
  });
  it('no box on a level line; and null when the column cannot hold them', () => {
    const tops = stackColumn([200], 500, [{ lo: 200, hi: 200 }], 4)!;
    expect(tops[0] >= 204 || tops[0] + FIT.chipH <= 196).toBe(true);
    expect(stackColumn(Array(11).fill(100), 500)).toBeNull();
  });
});

describe('columnsPlan («رسومي» on a computer)', () => {
  for (const [name, w, h] of STAGES) {
    for (const [count, items] of [[9, entered(NINE_T)], [16, entered(SIXTEEN_T)]] as const) {
      for (const chosen of [null, SIX, THIRTEEN]) {
        it(`${name}, ${count} measurements, ${chosen?.length ?? 0} preferences: the boxes in the two columns, none on the thobe, on a card or on another`, () => {
          const plan = columnsPlan(w, h, DRAWN.thobe, items, chosen)!;
          // Sixteen with the cards may leave an arrow no way round a box: then around the thobe (the test below).
          if (!plan && count === 16 && chosen) return;
          expect(plan).toBeTruthy();
          // The thobe as tall as the stage (or as wide as its room), in the middle.
          expect(Math.max(plan.art.h / h, plan.art.w / (w - 2 * (FIT.chipW + COLUMNS.lead) - (chosen ? 2 * (CARD.min + 22) : 0)))).toBeGreaterThan(0.99);
          expect(Math.abs(plan.art.x + plan.art.w / 2 - w / 2)).toBeLessThan(1);
          const all = plan.pages.flat();
          expect(all.map((c) => c.key).sort()).toEqual(items.map((i) => i.key).sort());
          for (const page of plan.pages) {
            for (const c of page) {
              const r = chip(c);
              expect([plan.columns.left, plan.columns.right]).toContain(c.x);
              expect(overlap(r, plan.art)).toBe(false);
              expect(r.y).toBeGreaterThanOrEqual(0);
              expect(r.y + r.h).toBeLessThanOrEqual(h);
              for (const card of plan.around?.cards ?? []) expect(overlap(r, { x: card.x, y: card.y, w: plan.around!.card, h: CARD.h })).toBe(false);
            }
            for (let i = 0; i < page.length; i++) for (let j = i + 1; j < page.length; j++) expect(overlap(chip(page[i]), chip(page[j]))).toBe(false);
          }
          for (const card of plan.around?.cards ?? []) {
            expect(card.x).toBeGreaterThanOrEqual(0);
            expect(card.x + plan.around!.card).toBeLessThanOrEqual(w);
          }
        });
      }
    }
  }

  it('a box is on its point\'s side, and the boxes of a column are in the order of their points (the dashed lines do not cross)', () => {
    const plan = columnsPlan(1432, 494, DRAWN.thobe, entered(NINE_T), null)!;
    const mid = plan.art.x + plan.art.w / 2;
    for (const c of plan.pages[0]) {
      if (c.at && Math.abs(c.at.x - mid) > plan.art.w * COLUMNS.middle) expect(c.x === plan.columns.right).toBe(c.at.x > mid);
    }
    for (const x of [plan.columns.left, plan.columns.right]) {
      const col = plan.pages[0].filter((c) => c.x === x && c.at).sort((a, b) => a.y - b.y);
      for (let i = 1; i < col.length; i++) expect(col[i].at!.y).toBeGreaterThanOrEqual(col[i - 1].at!.y);
    }
  });

  it('every one of the nine on the founder\'s screen at once, with and without preferences', () => {
    expect(columnsPlan(1432, 494, DRAWN.thobe, entered(NINE_T), null)!.size).toBe(9);
    expect(columnsPlan(1432, 494, DRAWN.thobe, entered(NINE_T), SIX)!.size).toBe(9);
  });

  it('a phone has no room for the two columns: no plan (the boxes stay on the drawing)', () => {
    expect(columnsPlan(341, 361, DRAWN.thobe, entered(NINE_T), null)).toBeNull();
  });

  it('figurePlan takes the columns on a computer, and keeps the boxes on the drawing on a phone', () => {
    const wide = figurePlan(NINE_T, false, 1432, 494, [], SIX)!;
    for (const c of wide.pages[0]) expect(overlap(chip(c), wide.art)).toBe(false);
    expect(wide.around?.cards).toHaveLength(6);
    const plain = figurePlan(NINE_T, false, 1432, 494, ['neck'], null)!;
    for (const c of plain.pages[0]) expect(overlap(chip(c), plain.art)).toBe(false);
    const phone = figurePlan(NINE_T, false, 341, 361, [], null)!;
    expect(phone.pages[0].some((c) => overlap(chip(c), phone.art))).toBe(true);
  });
});

describe('the preferences\' arrows and the measurements\' boxes (ت3)', () => {
  for (const [name, w, h] of STAGES) {
    it(`${name}: no arrow ever under a box, with 9 and 16 measurements (6 and 13 preferences)`, () => {
      for (const [fields, items] of [[NINE_T, entered(NINE_T)], [SIXTEEN_T, entered(SIXTEEN_T)]] as const) {
        for (const chosen of [SIX, THIRTEEN]) {
          const plan = columnsPlan(w, h, DRAWN.thobe, items, chosen);
          const bare = columnsPlan(w, h, DRAWN.thobe, items, null)!;
          // The golden 23 (red on the first run): sixteen filled a column and an arrow passed under a box. Where the arrows
          // cannot go round the boxes, the preferences go around the thobe instead -- and the cards never cost a page.
          if (!plan) {
            const around = figurePlan(fields, false, w, h, [], chosen)!;
            expect(around.around, `${name} ${items.length} ${chosen.length}: around the thobe`).toBeTruthy();
            continue;
          }
          expect(plan.size, `${name} ${items.length} ${chosen.length}`).toBe(bare.size);
          expect('crossed' in plan).toBe(false);
          for (const card of plan.around!.cards) {
            const y = card.tip.y;
            expect(card.bend.y).toBe(y);
            expect(y).toBeGreaterThanOrEqual(card.y);
            expect(y).toBeLessThanOrEqual(card.y + CARD.h);
            const [a, b] = [Math.min(card.bend.x, card.tip.x), Math.max(card.bend.x, card.tip.x)];
            for (const c of plan.pages.flat()) {
              const crosses = c.x < b && c.x + FIT.chipW > a && c.y < y + 4 && c.y + FIT.chipH > y - 4;
              expect(crosses, `${name} ${card.key} ${c.key}`).toBe(false);
            }
          }
        }
      }
    });
  }
  it('all nine at once with six preferences on the founder\'s screen and on 1366x657', () => {
    expect(columnsPlan(1432, 494, DRAWN.thobe, entered(NINE_T), SIX)!.size).toBe(9);
    expect(columnsPlan(1309, 422, DRAWN.thobe, entered(NINE_T), SIX)!.size).toBe(9);
  });
});
