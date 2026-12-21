/**
 * A piece's measurements in a box that never scrolls
 * (seen-piece-measure-fit-screen-task.md): the arrangements a view may take in
 * the room it is given, best first. Pure, so "nothing leaves the box, nothing
 * sits on another" is counted here and tested; the page then checks what it
 * drew and steps to the next arrangement if a long name made one taller.
 */

export const FIT = {
  /** A measurement in one line: number, name, field, unit, note. */
  lineH: 52,
  /** The same with its name over its field (a narrow column). */
  lineTallH: 68,
  gap: 8,
  /** The least width of a one-line measurement, widest first: under it the name has no room beside the 96px field. */
  lineMin: [330, 310],
  /** The least width of a name-over-field measurement: its field is the column's width, never under 96. */
  lineTallMin: [140, 120, 98],
  /** A measurement's box on the drawing («رسومي»). */
  chipW: 104,
  chipH: 50,
  chipGap: 4,
  /** The same on a thobe drawn under `wholeFrom` px high: its number and its value, its name in the value's place while it is empty. */
  pillW: 96,
  pillH: 34,
  wholeFrom: 560,
  /** A dress's boxes are this much wider: its names are longer. */
  dressMore: 14,
  /** A small thobe takes no more than this at once: past it they are shown `page` at a time. */
  pillMost: 11,
  /** The drawing never narrower than this between its two sides. */
  figureMin: 180,
  /** The measurements on a screen at a time when they do not all fit (the task's «1 إلى 9» and «10 إلى 16»). */
  page: 9,
} as const;

export interface GridPlan { cols: number; tall: boolean }

const rowsHeight = (rows: number, tall: boolean): number => (rows <= 0 ? 0 : rows * (tall ? FIT.lineTallH : FIT.lineH) + (rows - 1) * FIT.gap);
const colsFor = (width: number, min: number): number => Math.max(1, Math.floor((width + FIT.gap) / (min + FIT.gap)));

/** The grids of `count` measurements that fit a box, widest lines first. */
export function gridPlans(width: number, height: number, count: number): GridPlan[] {
  const plans: GridPlan[] = [];
  const add = (min: number, tall: boolean) => {
    if (width < min) return;
    const cols = Math.min(colsFor(width, min), Math.max(1, count));
    if (rowsHeight(Math.ceil(count / cols), tall) > height) return;
    if (!plans.some((p) => p.cols === cols && p.tall === tall)) plans.push({ cols, tall });
  };
  for (const min of FIT.lineMin) add(min, false);
  for (const min of FIT.lineTallMin) add(min, true);
  return plans;
}

/**
 * «بيانات» over the box's height (seen-full-live-test-2026-12-13-task.md, ت4): the height of a row of `count`
 * one-line measurements in `cols` columns that fills `height`, 96px at the most (the field grows with it).
 * null: no more room than a line's own, or name-over-field lines (a phone).
 */
export function gridRow(height: number, count: number, cols: number, tall: boolean): number | null {
  if (tall) return null;
  const rows = Math.max(1, Math.ceil(count / cols));
  const row = Math.min(96, Math.floor((height - (rows - 1) * FIT.gap) / rows));
  return row > FIT.lineH ? row : null;
}

export type DrawingPlan =
  /** [a side] [the drawing] [a side]: the drawing `figure` px wide, each side `cols` columns of measurements. */
  | { kind: 'beside'; tall: boolean; cols: number; figure: number }
  /** The drawing above, `figure` px high, and the measurements in a grid under it. */
  | { kind: 'stack'; figure: number; grid: GridPlan };

/**
 * «بيانات ورسم» in a box: the drawing as tall as the box between the two
 * sides of the shop's template (`start` and `end` measurements) while both
 * have room -- one-line measurements first, then the name over the field, in
 * one column a side and then more; else the drawing above and the
 * measurements under it. `ratio`: the drawing's width for its height.
 */
export function drawingPlans(width: number, height: number, start: number, end: number, ratio: number): DrawingPlan[] {
  const plans: DrawingPlan[] = [];
  const most = Math.max(start, end);
  const figureFor = (line: number, cols: number) => Math.floor(Math.min(height * ratio, width - 2 * (cols * line + (cols - 1) * FIT.gap + FIT.gap)));
  for (const [tall, cols] of [[false, 1], [true, 1], [true, 2], [true, 3]] as const) {
    const least = figureFor(tall ? FIT.lineTallMin[2] : FIT.lineMin[1], cols);
    if (least < FIT.figureMin || rowsHeight(Math.ceil(most / cols), tall) > height) continue;
    // The names get a wider column while that takes no more than a fifth of the drawing (a long name then stays on one line).
    const wider = tall ? FIT.lineTallMin.map((line) => figureFor(line, cols)).find((f) => f >= FIT.figureMin && f >= least * 0.8) : undefined;
    plans.push({ kind: 'beside', tall, cols, figure: wider ?? least });
  }
  for (const part of [0.36, 0.28, 0.22, 0.16]) {
    const figure = Math.round(height * part);
    for (const grid of gridPlans(width, height - figure - FIT.gap, start + end)) plans.push({ kind: 'stack', figure, grid });
  }
  return plans;
}

export interface Rect { x: number; y: number; w: number; h: number }
export interface Pt { x: number; y: number }
export interface ChipPlace { key: string; x: number; y: number; /** Its point on the drawing; none for a measurement with no place there. */ at: { x: number; y: number } | null }

const hits = (a: Rect, b: Rect, gap: number) => a.x < b.x + b.w + gap && a.x + a.w + gap > b.x && a.y < b.y + b.h + gap && a.y + a.h + gap > b.y;

/** A measurement's box on the drawing, px; `small`: the one that shows its number and its value alone. */
export interface ChipBox { w: number; h: number; small: boolean }

/** The box for a drawing `artHeight` px high (seen-figure-measures-on-thobe-task.md, item 2); no name the shop starts with is cut in it. */
export function chipBox(artHeight: number, dress = false): ChipBox {
  const more = dress ? FIT.dressMore : 0;
  return artHeight >= FIT.wholeFrom ? { w: FIT.chipW + more, h: FIT.chipH, small: false } : { w: FIT.pillW + more, h: FIT.pillH, small: true };
}

/** Where the boxes may go, when it is not the whole stage, and their size when it is not the whole box's. */
export interface ChipRoom {
  left?: number;
  right?: number;
  top?: number;
  bottom?: number;
  size?: { w: number; h: number };
}

/**
 * The measurements' boxes on the drawing («رسومي»): each on its point; one
 * that would sit on another, or on a mark, takes the nearest free place --
 * up or down before aside (a step aside counts double), so it stays by its
 * part. null: the box has no room for them all -- the page then shows fewer
 * at a time. Never one on another, never outside the box, nor outside the
 * `room`'s zone.
 */
export function placeChips(
  items: readonly { key: string; at: { x: number; y: number } | null }[],
  width: number, height: number, taken: readonly Rect[] = [], room: ChipRoom = {},
): ChipPlace[] | null {
  const { w, h } = room.size ?? { w: FIT.chipW, h: FIT.chipH };
  const gap = FIT.chipGap;
  const minX = Math.max(1, room.left ?? 0);
  const maxX = Math.min(width - 1, room.right ?? width) - w;
  const minY = Math.max(1, room.top ?? 0);
  const maxY = Math.min(height - 2, room.bottom ?? height) - h;
  if (maxX < minX || maxY < minY) return null;
  const placed: ChipPlace[] = [];
  const busy: Rect[] = [...taken];
  const free = (x: number, y: number) => {
    const box = { x, y, w, h };
    return !busy.some((b) => hits(box, b, gap));
  };
  for (const item of items) {
    // A measurement with no place on the drawing starts from the bottom corner and takes the first free place.
    const from = item.at ?? { x: minX + w / 2, y: height };
    const x0 = Math.min(Math.max(from.x - w / 2, minX), maxX);
    const y0 = Math.min(Math.max(from.y - h / 2, minY), maxY);
    let found: { x: number; y: number } | null = free(x0, y0) ? { x: x0, y: y0 } : null;
    if (!found) {
      let best = Infinity;
      // Every place on a 6px grid through its own point, the nearest free one kept.
      for (let x = x0 - Math.floor((x0 - minX) / 6) * 6; x <= maxX; x += 6) {
        for (let y = y0 - Math.floor((y0 - minY) / 6) * 6; y <= maxY; y += 6) {
          const cost = Math.hypot((x - x0) * 2, y - y0);
          if (cost < best && free(x, y)) { best = cost; found = { x, y }; }
        }
      }
    }
    if (!found) return null;
    busy.push({ ...found, w, h });
    placed.push({ key: item.key, x: found.x, y: found.y, at: item.at });
  }
  return placed;
}

/** How many measurements a screen may hold at a time, most first: all of them, then the task's nine, then fewer. */
export function pageSizes(count: number): number[] {
  return [count, ...[FIT.page, 8, 6, 5, 4, 3, 2, 1].filter((n) => n < count)];
}

export function pagesOf<T>(items: readonly T[], size: number): T[][] {
  const pages: T[][] = [];
  for (let i = 0; i < items.length; i += Math.max(1, size)) pages.push(items.slice(i, i + Math.max(1, size)));
  return pages.length ? pages : [[]];
}

/**
 * A preference's button beside the piece's thobe. `w`: its width where there is room, so the
 * option's drawing takes nothing from its name (seen-pref-shape-cards-task.md, decision 2); `min`: the
 * width it narrows to before the thobe is drawn smaller for it.
 */
export const CARD = { w: 150, min: 118, h: 44, gap: 6, /** Between a card and the thobe. */ run: 12 } as const;

/**
 * The chosen option's drawing in a card `width` wide: the drawing's side and its box's, px. null: the
 * card is too narrow for one, and its words take the width.
 */
export function prefShape(width: number): { art: number; box: number } | null {
  if (width < 100) return null;
  return width >= 140 ? { art: 32, box: 38 } : width >= CARD.min ? { art: 26, box: 32 } : { art: 24, box: 28 };
}

/** A preference's place on the drawing's canvas, the side its button goes to, and whether an option of it is chosen. */
export interface PrefPoint { key: string; x: number; y: number; side: 'L' | 'R'; chosen?: boolean }

/** A preference's button. Nothing joins it to the thobe: its side and its height say what it is of (seen-figure-measures-on-thobe-task.md, decision 4). */
export interface PrefCard { key: string; side: 'L' | 'R'; x: number; y: number }

/**
 * The buttons of both sides in a stage `height` high: each at its point's
 * height (`y`, px), moved down when another is there and back up when it
 * would leave the stage. What a side has no height for is counted -- those
 * with nothing chosen first, a chosen one only when there are not even lines
 * for the chosen -- and that side's last line is the button's that opens them
 * all (one button: when both are full, the side that loses no chosen one by
 * it, the right before the left). When it would cost a chosen one its line
 * though they all fit, no button: `more` is null with `hidden` over zero, and
 * the box's own heading says how many.
 */
export function stackCards(height: number, prefs: readonly { key: string; side: 'L' | 'R'; y: number; chosen?: boolean }[]): {
  cards: { key: string; side: 'L' | 'R'; y: number }[]; hidden: number; more: 'L' | 'R' | null;
} {
  const perSide = (h: number) => Math.max(0, Math.floor((h + CARD.gap) / (CARD.h + CARD.gap)));
  const bySide = (side: 'L' | 'R') => prefs.filter((c) => c.side === side).sort((a, b) => a.y - b.y);
  const short = height - CARD.h - CARD.gap;
  const full = (['R', 'L'] as const).filter((side) => bySide(side).length > perSide(height));
  const on = (side: 'L' | 'R') => bySide(side).filter((c) => c.chosen).length;
  const allFit = on('L') <= perSide(height) && on('R') <= perSide(height);
  const more = full.find((side) => on(side) <= perSide(short)) ?? (allFit ? null : full[0]) ?? null;
  const cards: { key: string; side: 'L' | 'R'; y: number }[] = [];
  let hidden = 0;
  for (const side of ['R', 'L'] as const) {
    let list = bySide(side);
    const room = side === more ? Math.max(0, short) : height;
    if (list.length > perSide(room)) {
      hidden += list.length - perSide(room);
      const kept = new Set([...list.filter((c) => c.chosen), ...list.filter((c) => !c.chosen)].slice(0, perSide(room)));
      list = list.filter((c) => kept.has(c));
    }
    const tops: number[] = [];
    let next = 0;
    for (const c of list) {
      const top = Math.max(c.y - CARD.h / 2, next, 0);
      tops.push(top);
      next = top + CARD.h + CARD.gap;
    }
    let limit = room;
    for (let i = tops.length - 1; i >= 0; i--) {
      tops[i] = Math.max(0, Math.min(tops[i], limit - CARD.h));
      limit = tops[i] - CARD.gap;
    }
    list.forEach((c, i) => cards.push({ key: c.key, side, y: tops[i] }));
  }
  return { cards, hidden, more };
}

export interface PrefsPlan {
  /** A card's width, and the thobe's box (px, from the stage's left top). */
  card: number;
  thobe: Rect;
  scale: number;
  /** The buttons of each side, top to bottom. */
  cards: PrefCard[];
  /** The preferences with no button: the stage is too short for them («+العدد تفضيلات»). */
  hidden: number;
  /** The side whose last line is that button's; null when every one has its card. */
  more: 'L' | 'R' | null;
}

/**
 * The piece's thobe with its preferences on both sides
 * (seen-piece-measure-fit-screen-task.md, phase 3): the thobe in the middle,
 * as tall as the stage; each card on its side, at its point's height, moved
 * down when another is there and back up when it would leave the stage. What
 * a side has no height for is counted, and that side's last line is the
 * button's that opens them all (one button: the right side's when both are full).
 * `view`: the part of the 880x1000 canvas drawn (x, y, w, h).
 */
export function prefsPlan(
  width: number, height: number,
  prefs: readonly PrefPoint[],
  view: Rect = { x: 0, y: 30, w: 880, h: 940 },
): PrefsPlan {
  const card = Math.max(0, Math.min(CARD.w, Math.floor(width * 0.33)));
  const scale = Math.max(0, Math.min(height / view.h, (width - 2 * (card + CARD.run)) / view.w));
  const thobe = { w: view.w * scale, h: view.h * scale, x: (width - view.w * scale) / 2, y: (height - view.h * scale) / 2 };
  const { cards, hidden, more } = stackCards(height, prefs.map((c) => ({ key: c.key, side: c.side, chosen: c.chosen, y: thobe.y + (c.y - view.y) * scale })));
  return {
    card, thobe, scale, hidden, more,
    cards: cards.map((c) => ({ ...c, x: c.side === 'R' ? width - card : 0 })),
  };
}
