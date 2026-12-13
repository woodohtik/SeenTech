import { describe, expect, it } from 'vitest';
import { CARD, FIT, drawingPlans, gridPlans, gridRow, pageSizes, pagesOf, placeChips, prefShape, prefsPlan, type Rect } from './compactFit';
import { THOBE_GEOMETRY } from '../figureGeometry';
import { STYLE_ANCHORS } from '../figureStyleZones';

// seen-piece-measure-fit-screen-task.md: the page of a piece's measurements never scrolls, at any of the
// eight windows. What each view may take in its box is counted here: nothing taller than the box, no
// box on another, and fewer at a time only when the box really has no room.

const gridHeight = (count: number, cols: number, tall: boolean) => {
  const rows = Math.ceil(count / cols);
  return rows * (tall ? FIT.lineTallH : FIT.lineH) + (rows - 1) * FIT.gap;
};
const overlap = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('gridPlans («بيانات»)', () => {
  it('a laptop: nine and sixteen in one-line measurements, all on screen', () => {
    for (const count of [9, 16]) {
      const [first] = gridPlans(800, 480, count);
      expect(first.tall).toBe(false);
      expect(gridHeight(count, first.cols, first.tall)).toBeLessThanOrEqual(480);
    }
  });

  it('a phone: the name goes over the field, in as many columns as the width holds', () => {
    const [first] = gridPlans(320, 360, 9);
    // Two columns would be five rows, taller than the box: three columns of three.
    expect(gridHeight(9, 2, true)).toBeGreaterThan(360);
    expect(first).toEqual({ cols: 3, tall: true });
  });

  it('every plan fits its box, and each column is at least its least width', () => {
    for (const [w, h] of [[1300, 780], [800, 480], [560, 520], [760, 780], [340, 440], [320, 340]]) {
      for (const count of [1, 9, 10, 16, 20]) {
        for (const p of gridPlans(w, h, count)) {
          expect(gridHeight(count, p.cols, p.tall)).toBeLessThanOrEqual(h);
          expect((w - (p.cols - 1) * FIT.gap) / p.cols).toBeGreaterThanOrEqual(p.tall ? 98 : 310);
        }
      }
    }
  });

  it('no room: no plan (the page shows fewer at a time)', () => {
    expect(gridPlans(320, 340, 16)).toEqual([]);
    expect(gridPlans(90, 600, 3)).toEqual([]);
  });
});

// seen-full-live-test-2026-12-13-task.md, ت4: the nine took the box's top third and the rest was empty.
describe('gridRow («بيانات» over the box\'s height)', () => {
  it('the rows grow to fill the height, 96px at the most', () => {
    expect(gridRow(494, 9, 3, false)).toBe(96);
    expect(gridRow(260, 9, 3, false)).toBe(Math.floor((260 - 2 * FIT.gap) / 3));
  });
  it('no taller row when there is no room, nor for the name-over-field lines', () => {
    expect(gridRow(3 * FIT.lineH + 2 * FIT.gap, 9, 3, false)).toBeNull();
    expect(gridRow(494, 9, 3, true)).toBeNull();
  });
});

describe('drawingPlans («بيانات ورسم»)', () => {
  const ratio = 880 / 940;

  it('a wide screen: the drawing as tall as the box, a column of one-line measurements each side', () => {
    const [first] = drawingPlans(1360, 780, 5, 4, ratio);
    expect(first).toMatchObject({ kind: 'beside', tall: false, cols: 1 });
    if (first.kind === 'beside') {
      expect(first.figure / ratio).toBeLessThanOrEqual(780);
      expect((1360 - first.figure) / 2 - FIT.gap).toBeGreaterThanOrEqual(FIT.lineMin[1]);
    }
  });

  it('a laptop: no room for one-line measurements beside the drawing -- the name over the field, the drawing as tall as the box', () => {
    const [first] = drawingPlans(749, 470, 5, 4, ratio);
    expect(first).toMatchObject({ kind: 'beside', tall: true, cols: 1, figure: Math.floor(470 * ratio) });
  });

  it('sixteen on a laptop: still beside the drawing, in more columns a side when one is too long', () => {
    const [first] = drawingPlans(749, 470, 8, 8, ratio);
    expect(first).toMatchObject({ kind: 'beside', tall: true, cols: 2 });
    if (first.kind === 'beside') expect(first.figure).toBeGreaterThanOrEqual(FIT.figureMin);
  });

  it('a tablet: the drawing gives a fifth of its width at most to the names beside it', () => {
    // 737 wide, the dress as wide as it is tall: 98px columns would leave it 525px and wrap the long names.
    const [first] = drawingPlans(737, 745, 5, 5, 1);
    expect(first).toEqual({ kind: 'beside', tall: true, cols: 1, figure: 737 - 2 * (140 + FIT.gap) });
    // A small box keeps the drawing: 463 wide leaves it 251px with the narrowest columns, and 207 with the next.
    const [small] = drawingPlans(463, 471, 5, 4, ratio);
    expect(small).toMatchObject({ kind: 'beside', tall: true, cols: 1, figure: 207 });
  });

  it('a narrow box: the drawing above, the measurements under it, nothing taller than the box', () => {
    const plans = drawingPlans(340, 440, 5, 4, ratio);
    expect(plans.length).toBeGreaterThan(0);
    for (const p of plans) {
      expect(p.kind).toBe('stack');
      if (p.kind === 'stack') expect(p.figure + FIT.gap + gridHeight(9, p.grid.cols, p.grid.tall)).toBeLessThanOrEqual(440);
    }
  });

  it('columns too long for the box are not offered beside the drawing', () => {
    for (const p of drawingPlans(900, 300, 8, 8, ratio)) {
      if (p.kind === 'beside') expect(Math.ceil(8 / p.cols) * (p.tall ? FIT.lineTallH : FIT.lineH) + (Math.ceil(8 / p.cols) - 1) * FIT.gap).toBeLessThanOrEqual(300);
    }
  });
});

describe('placeChips («رسومي»)', () => {
  const view = { x: 0, y: 30, w: 880, h: 940 };
  const onThobe = (w: number, h: number, keys: readonly string[]) => {
    const s = Math.min(h / view.h, w / view.w);
    const ox = (w - view.w * s) / 2; const oy = (h - view.h * s) / 2;
    return keys.map((key) => {
      const at = THOBE_GEOMETRY[key as keyof typeof THOBE_GEOMETRY].at;
      return { key, at: { x: ox + (at.x - view.x) * s, y: oy + (at.y - view.y) * s } };
    });
  };
  const NINE = ['length', 'shoulder', 'sleeve', 'chest', 'neck', 'handWidth', 'midSleeveWidth', 'cuffLength', 'bottomWidth'];
  const ALL = Object.keys(THOBE_GEOMETRY);

  it('nine on a laptop and on a phone: each in the box, none on another', () => {
    for (const [w, h] of [[820, 480], [560, 430], [340, 440], [320, 350]]) {
      const placed = placeChips(onThobe(w, h, NINE), w, h);
      expect(placed, `${w}x${h}`).not.toBeNull();
      const boxes = placed!.map((p) => ({ x: p.x, y: p.y, w: FIT.chipW, h: FIT.chipH }));
      for (const b of boxes) {
        expect(b.x).toBeGreaterThanOrEqual(0); expect(b.y).toBeGreaterThanOrEqual(0);
        expect(b.x + b.w).toBeLessThanOrEqual(w); expect(b.y + b.h).toBeLessThanOrEqual(h);
      }
      for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) expect(overlap(boxes[i], boxes[j]), `${w}x${h}: ${placed![i].key} / ${placed![j].key}`).toBe(false);
    }
  });

  it('sixteen on a wide screen: all sixteen, none on another', () => {
    const placed = placeChips(onThobe(1300, 780, ALL), 1300, 780);
    expect(placed).toHaveLength(16);
    const boxes = placed!.map((p) => ({ x: p.x, y: p.y, w: FIT.chipW, h: FIT.chipH }));
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) expect(overlap(boxes[i], boxes[j])).toBe(false);
  });

  it('a box keeps off what is already there (the scissors marks)', () => {
    const w = 820; const h = 480;
    const mark = { x: 400, y: 100, w: 44, h: 44 };
    const placed = placeChips(onThobe(w, h, NINE), w, h, [mark])!;
    for (const p of placed) expect(overlap({ x: p.x, y: p.y, w: FIT.chipW, h: FIT.chipH }, mark)).toBe(false);
  });

  it('no room for them all: null, never a box on another', () => {
    expect(placeChips(onThobe(230, 160, ALL), 230, 160)).toBeNull();
    expect(placeChips(onThobe(90, 400, NINE), 90, 400)).toBeNull();
  });

  it('a measurement with no place on the drawing still gets a box', () => {
    const placed = placeChips([...onThobe(820, 480, NINE), { key: 'own', at: null }], 820, 480)!;
    expect(placed.find((p) => p.key === 'own')).toMatchObject({ at: null });
  });
});

describe('pages', () => {
  it('all at once first, then the nine of the task, then fewer', () => {
    expect(pageSizes(16).slice(0, 3)).toEqual([16, 9, 8]);
    expect(pageSizes(9)).toEqual([9, 8, 6, 5, 4, 3, 2, 1]);
    expect(pageSizes(4)).toEqual([4, 3, 2, 1]);
  });

  it('sixteen by nine: «1 إلى 9» and «10 إلى 16»', () => {
    const pages = pagesOf(Array.from({ length: 16 }, (_, i) => i + 1), 9);
    expect(pages.map((p) => [p[0], p[p.length - 1]])).toEqual([[1, 9], [10, 16]]);
  });
});

describe('prefsPlan (the chosen preferences beside the piece\'s thobe)', () => {
  const all = Object.entries(STYLE_ANCHORS).map(([key, a]) => ({ key, ...a }));
  const six = all.filter((c) => ['collarType', 'collarPadding', 'pocketShape', 'closureType', 'cuffType', 'cuttingType'].includes(c.key));
  const rects = (plan: ReturnType<typeof prefsPlan>) => plan.cards.map((c) => ({ x: c.x, y: c.y, w: plan.card, h: CARD.h }));

  it('six and thirteen, in a side column and on a phone: every card in the stage, none on another nor on the thobe', () => {
    for (const [w, h] of [[410, 400], [356, 330], [450, 620], [340, 440], [320, 300]]) {
      for (const chosen of [six, all]) {
        const plan = prefsPlan(w, h, chosen);
        const boxes = rects(plan);
        for (const b of boxes) {
          expect(b.x).toBeGreaterThanOrEqual(0); expect(b.y).toBeGreaterThanOrEqual(0);
          expect(b.x + b.w).toBeLessThanOrEqual(w + 0.01); expect(b.y + b.h).toBeLessThanOrEqual(h + 0.01);
          expect(overlap(b, plan.thobe), `${w}x${h}: a card on the thobe`).toBe(false);
        }
        for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) expect(overlap(boxes[i], boxes[j]), `${w}x${h}`).toBe(false);
        expect(plan.cards.length + plan.hidden).toBe(chosen.length);
        // The button for the rest is its side's last line: no card of that side is on it.
        expect(plan.more !== null).toBe(plan.hidden > 0);
        if (plan.more) for (const c of plan.cards.filter((x) => x.side === plan.more)) expect(c.y + CARD.h).toBeLessThanOrEqual(h - CARD.h - CARD.gap + 0.01);
      }
    }
  });

  // seen-pref-shape-cards-task.md, phase 2: a third of the stage, 150 at the most (it was three tenths and 118).
  it('a card is a third of the stage wide, 150 at the most', () => {
    expect(prefsPlan(600, 620, all).card).toBe(150);
    expect(prefsPlan(450, 620, all).card).toBe(148);
    expect(prefsPlan(340, 440, all).card).toBe(112);
    expect(prefsPlan(280, 440, all).card).toBe(92);
  });

  it('the drawing in a card: 32 in a box of 38 from 140px, 26 in 32 under it, none under 100', () => {
    expect(prefShape(150)).toEqual({ art: 32, box: 38 });
    expect(prefShape(140)).toEqual({ art: 32, box: 38 });
    expect(prefShape(139)).toEqual({ art: 26, box: 32 });
    expect(prefShape(100)).toEqual({ art: 26, box: 32 });
    expect(prefShape(99)).toBeNull();
    // The box is inside the card's 44px, its border and a pixel each side counted.
    expect(prefShape(150)!.box).toBeLessThanOrEqual(CARD.h - 4);
  });

  it('each card is on its side, in the order of its place on the thobe', () => {
    const plan = prefsPlan(450, 620, all);
    for (const side of ['L', 'R'] as const) {
      const cards = plan.cards.filter((c) => c.side === side);
      expect(cards.every((c) => STYLE_ANCHORS[c.key as keyof typeof STYLE_ANCHORS].side === side)).toBe(true);
      const ys = cards.map((c) => STYLE_ANCHORS[c.key as keyof typeof STYLE_ANCHORS].y);
      expect(ys).toEqual([...ys].sort((a, b) => a - b));
      expect(cards.every((c) => (side === 'R' ? c.x === 450 - plan.card : c.x === 0))).toBe(true);
    }
  });

  it('a stage too short for a side: the rest is counted, and that side keeps its last line for their button', () => {
    const plan = prefsPlan(410, 160, all);
    expect(plan.hidden).toBeGreaterThan(0);
    expect(plan.more).toBe('R');
    // Three lines of cards: the right side gives its last one to the button, the left keeps all three.
    expect(plan.cards.filter((c) => c.side === 'R')).toHaveLength(2);
    expect(plan.cards.filter((c) => c.side === 'L')).toHaveLength(3);
  });

  it('only the left side is full: the button is the left side\'s', () => {
    const left = all.filter((c) => c.side === 'L');
    const plan = prefsPlan(410, 160, left);
    expect(plan.more).toBe('L');
    expect(plan.cards.length + plan.hidden).toBe(left.length);
  });

  it('room for them all: none is hidden', () => {
    expect(prefsPlan(450, 620, all).hidden).toBe(0);
    expect(prefsPlan(410, 400, six).hidden).toBe(0);
  });
});
