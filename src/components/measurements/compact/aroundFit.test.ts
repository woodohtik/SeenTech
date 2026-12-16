import { describe, expect, it } from 'vitest';
import { AROUND, aroundPlan, chipsOnArt } from './aroundFit';
import { CARD, chipBox, FIT, type ChipPlace, type PrefCard, type Rect } from './compactFit';
import { DRAWN } from './CompactDrawing';
import { thobeFieldAt } from '../figureGeometry';
import { STYLE_ANCHORS } from '../figureStyleZones';
import { resolveMeasurementTemplate, type TemplateRow } from '../../../constants/measurementTemplate';

// seen-figure-measures-on-thobe-task.md: every measurement's box is on the thobe itself, its middle in the thobe's
// rectangle, none on another; every preference is a button on its side, chosen or not, and no line joins one to the
// thobe. It replaces the two columns beside the thobe (ت3 of the live test) and the arrows of 7 December.

const row = (field_key: string, i: number): TemplateRow => ({
  field_key, kind: 'builtin', label_ar: null, label_en: null, label_ur: null, sort: 10 + i, tier: 'basic', column_side: i < 4 ? 'start' : 'end',
  required: false, hidden: false, customer_visible: false, archived: false, zone: null, max_cm: 200,
});
const entered = (rows: TemplateRow[]) => resolveMeasurementTemplate(rows, 'thobe').filter((f) => f.slot > 0).map((f) => ({ key: f.key, at: thobeFieldAt(f) }));
const NINE = entered([]);
const SIXTEEN = entered(['sleeveCuff', 'sleeveTopWidth', 'sleeveHem', 'cuffWidth', 'waist', 'bottomHem', 'neckFold'].map(row));
const CHOSEN = ['collarType', 'collarPadding', 'pocketShape', 'closureType', 'cuffType', 'cuttingType'];
// The thirteen, six of them chosen.
const PREFS = Object.entries(STYLE_ANCHORS).map(([key, a]) => ({ key, ...a, chosen: CHOSEN.includes(key) }));

// The measurements' stage: the task's three, the new order's at its other windows, and the customer's page's.
const STAGES: [string, number, number][] = [
  ['1366x657', 870, 383], ['1920x1080', 1420, 782], ['1280x720', 784, 446], ['1536x730', 1040, 456], ['1440x900', 944, 626],
  ['customer 1920x969', 1863, 726], ['customer 1366x657', 1309, 422], ['customer 1024x704', 967, 461],
];

const chipRect = (c: ChipPlace, size: { w: number; h: number }): Rect => ({ x: c.x, y: c.y, w: size.w, h: size.h });
const cardRect = (c: PrefCard, w: number): Rect => ({ x: c.x, y: c.y, w, h: CARD.h });
const overlap = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const expectOnThobe = (page: readonly ChipPlace[], size: { w: number; h: number }, art: Rect, w: number, h: number) => {
  const boxes = page.map((c) => chipRect(c, size));
  boxes.forEach((b, i) => {
    const middle = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
    expect(middle.x >= art.x - 0.01 && middle.x <= art.x + art.w + 0.01 && middle.y >= art.y - 0.01 && middle.y <= art.y + art.h + 0.01, `${page[i].key} on the thobe`).toBe(true);
    expect(b.x >= 0 && b.y >= 0 && b.x + b.w <= w && b.y + b.h <= h, `${page[i].key} in the stage`).toBe(true);
    boxes.slice(i + 1).forEach((o, j) => expect(overlap(b, o), `${page[i].key} on ${page[i + 1 + j].key}`).toBe(false));
  });
};

describe('aroundPlan («رسومي» on a computer)', () => {
  for (const [name, w, h] of STAGES) {
    for (const [count, items] of [[9, NINE], [16, SIXTEEN]] as const) {
      it(`${name}, ${count} measurements: every box on the thobe, none on another nor on a button; every preference a button`, () => {
        const plan = aroundPlan(w, h, DRAWN.thobe, items, PREFS)!;
        expect(plan).toBeTruthy();
        expect(plan.pages.flat().map((c) => c.key)).toEqual(items.map((i) => i.key));
        if (count === 9) expect(plan.pages).toHaveLength(1);
        expect(plan.box).toEqual(chipBox(plan.art.h));
        expect(plan.cards.length + plan.hidden).toBe(13);
        for (const page of plan.pages) {
          expectOnThobe(page, plan.box, plan.art, w, h);
          for (const c of page) for (const card of plan.cards) expect(overlap(chipRect(c, plan.box), cardRect(card, plan.card)), `${c.key} on the button ${card.key}`).toBe(false);
        }
        for (const card of plan.cards) {
          expect(card.x).toBeGreaterThanOrEqual(0); expect(card.x + plan.card).toBeLessThanOrEqual(w);
          expect(card.y).toBeGreaterThanOrEqual(0); expect(card.y + CARD.h).toBeLessThanOrEqual(h);
          expect(overlap(cardRect(card, plan.card), plan.art), `${card.key} on the thobe`).toBe(false);
        }
        plan.cards.forEach((a, i) => plan.cards.slice(i + 1).forEach((b) => expect(overlap(cardRect(a, plan.card), cardRect(b, plan.card)), `${a.key} on ${b.key}`).toBe(false)));
        // Nothing chosen is behind «+العدد تفضيلات».
        expect(CHOSEN.filter((k) => !plan.cards.some((c) => c.key === k))).toEqual([]);
      });
    }
  }

  it('the thobe is as tall as the stage, in the middle; a box not moved is centred on its point', () => {
    const plan = aroundPlan(1420, 782, DRAWN.thobe, NINE, PREFS)!;
    expect(plan.art.h).toBeCloseTo(782, 5);
    expect(plan.art.x + plan.art.w / 2).toBeCloseTo(710, 5);
    const chest = plan.pages[0].find((c) => c.key === 'chest')!;
    expect(chest.x + plan.box.w / 2).toBeCloseTo(chest.at!.x, 5);
    expect(chest.y + plan.box.h / 2).toBeCloseTo(chest.at!.y, 5);
  });

  it('sixteen on a small thobe are shown nine and seven, never in columns beside it', () => {
    const plan = aroundPlan(870, 383, DRAWN.thobe, SIXTEEN, PREFS)!;
    expect(plan.box.small).toBe(true);
    expect(plan.pages.map((p) => p.length)).toEqual([9, 7]);
    expect(new Set(plan.pages[0].map((c) => Math.round(c.x))).size).toBeGreaterThan(2);
  });

  it('the buttons carry no line, and are in the order of their places on the thobe', () => {
    const plan = aroundPlan(1040, 456, DRAWN.thobe, NINE, PREFS)!;
    for (const card of plan.cards) expect(Object.keys(card).sort()).toEqual(['key', 'side', 'x', 'y']);
    for (const side of ['L', 'R'] as const) {
      const column = plan.cards.filter((c) => c.side === side);
      const height = (k: string) => STYLE_ANCHORS[k as keyof typeof STYLE_ANCHORS].y;
      expect(column.map((c) => c.key)).toEqual([...column].sort((a, b) => height(a.key) - height(b.key)).map((c) => c.key));
      column.slice(1).forEach((c, i) => expect(c.y).toBeGreaterThanOrEqual(column[i].y + CARD.h + CARD.gap - 0.001));
    }
  });

  it('a choice moves nothing: the thobe and the boxes are the same with six chosen and with none', () => {
    const six = aroundPlan(870, 383, DRAWN.thobe, NINE, PREFS)!;
    const none = aroundPlan(870, 383, DRAWN.thobe, NINE, PREFS.map((p) => ({ ...p, chosen: false })))!;
    expect(none.art).toEqual(six.art);
    expect(none.pages).toEqual(six.pages);
  });

  it('a stage too short for a side: the rest is counted, behind a button on that column\'s last line', () => {
    const plan = aroundPlan(1309, 200, DRAWN.thobe, NINE, PREFS)!;
    expect(plan.hidden).toBeGreaterThan(0);
    expect(plan.cards.length + plan.hidden).toBe(13);
    expect(plan.more!.y).toBe(200 - CARD.h);
    for (const c of plan.cards.filter((card) => card.x === plan.more!.x)) expect(c.y + CARD.h).toBeLessThanOrEqual(200 - CARD.h);
  });

  it('a stage with no room for the two columns and a box between them: no plan', () => {
    expect(aroundPlan(360, 300, DRAWN.thobe, NINE, PREFS)).toBeNull();
  });

  it('a button is 150 wide where there is room, 118 at the least, and the thobe is never drawn smaller for a wider one', () => {
    expect(aroundPlan(1863, 726, DRAWN.thobe, NINE, PREFS)!.card).toBe(150);
    const tight = aroundPlan(700, 600, DRAWN.thobe, NINE, PREFS)!;
    expect(tight.card).toBe(118);
    expect(tight.scale).toBeCloseTo((700 - 2 * (118 + AROUND.gap)) / DRAWN.thobe.w, 6);
    for (let w = 660; w <= 1100; w += 4) expect([150, 142, 134, 126, 118]).toContain(aroundPlan(w, 380, DRAWN.thobe, NINE, PREFS)!.card);
  });
});

describe('chipsOnArt (a phone, and a garment with no buttons around it)', () => {
  it('the phone\'s stage 344x477, the nine: on the thobe, not over nor under it', () => {
    const scale = Math.min(477 / DRAWN.thobe.h, 344 / DRAWN.thobe.w);
    const art = { x: 0, y: (477 - DRAWN.thobe.h * scale) / 2, w: DRAWN.thobe.w * scale, h: DRAWN.thobe.h * scale };
    const points = NINE.map((i) => ({ key: i.key, at: i.at && { x: art.x + (i.at.x - DRAWN.thobe.x) * scale, y: art.y + (i.at.y - DRAWN.thobe.y) * scale } }));
    const plan = chipsOnArt(points, 344, 477, art)!;
    expect(plan.box).toEqual({ w: FIT.pillW, h: FIT.pillH, small: true });
    expect(plan.pages).toHaveLength(1);
    expectOnThobe(plan.pages[0], plan.box, art, 344, 477);
  });

  it('the scissors marks give way before the measurements are shown fewer at a time', () => {
    const art = { x: 0, y: 0, w: 200, h: 214 };
    const points = NINE.map((i) => ({ key: i.key, at: i.at && { x: i.at.x * 0.227, y: (i.at.y - 30) * 0.227 } }));
    const wall = [{ x: 0, y: 0, w: 200, h: 180 }];
    const plan = chipsOnArt(points, 200, 214, art, wall)!;
    expect(plan.marks).toBe(false);
    expect(plan.size).toBe(chipsOnArt(points, 200, 214, art)!.size);
  });
});
