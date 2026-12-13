/**
 * «رسومي» with the measurements in two columns beside the thobe (seen-full-live-test-2026-12-13-task.md, ت3).
 *
 * The boxes used to be placed on the drawing, each near its point: on a full thobe they sat on its parts and on
 * one another, and the preferences' arrows ran through them. Now, edge to edge:
 *
 *   [preference cards] [measurements] [the thobe] [measurements] [preference cards]
 *
 * - The thobe is as tall as the stage (narrower only when the width has no room for it).
 * - Each measurement goes to the column on its point's side (the middle ones to the emptier column; a column
 *   with more than it holds gives its middle-most ones to the other), at its point's height, moved down and
 *   then back up to the nearest free place, in the order of the points -- the dashed lines from the points
 *   to the boxes do not cross.
 * - The preferences' cards are the outer columns; an arrow goes from its dot on the thobe to just before the
 *   measurements' column, then level across it to its card. No box is on those level lines while the column
 *   has the room; when the cards fill its height (many preferences, a short screen), a line passes under the
 *   boxes -- drawn before them, so it never crosses one -- rather than showing the measurements fewer at a time.
 *
 * null: the stage is too narrow for the two columns and a thobe of COLUMNS.minArt (a phone): the page then keeps
 * the boxes on the drawing. Pure, so all of it is counted here and tested.
 */
import { CARD, FIT, pagesOf, pageSizes, stackCards, type ChipPlace, type PrefCard, type PrefPoint, type Pt, type Rect } from './compactFit';
import { AROUND } from './aroundFit';

export const COLUMNS = {
  /** Between the thobe's edge and a measurements' column: the dashed lines' room. */
  lead: 24,
  /** The thobe is never drawn narrower than this between the columns. */
  minArt: 160,
  /** A point this close to the thobe's middle (a share of its width) has no side. */
  middle: 0.08,
  /** Where an arrow turns level, before the measurements' column. */
  turn: 8,
} as const;

/** How far from its card's middle an arrow may end on the card's edge. */
const REACH = (CARD.h - 20) / 2;

export interface ColumnsPlan {
  size: number;
  pages: ChipPlace[][];
  art: Rect;
  scale: number;
  /** The two measurements' columns: their left edges (each is a box wide and the stage high). */
  columns: { left: number; right: number };
  /** The preferences around it (only when `chosen` is given). */
  around?: { card: number; cards: PrefCard[]; hidden: number; more: Pt | null };
}

/** The widest card the stage has outside a column: CARD.w at the most, CARD.min at the least; null under it. */
function cardWidth(room: number): number | null {
  for (let card = CARD.w; card > CARD.min; card -= AROUND.narrow) if (room >= card + AROUND.gap) return card;
  return room >= CARD.min + AROUND.gap ? CARD.min : null;
}

/** A level line's room in a column: it may cross anywhere from `lo` to `hi` (along its card's edge). */
export interface Band { lo: number; hi: number }

/**
 * Tops for boxes wanted at `want` (their middles, in order) in a column `height` high, each as near its own as
 * the others allow, in the same order, and every band left a free line (`clear` px from any box) to cross at.
 * null: they do not fit.
 */
export function stackColumn(want: readonly number[], height: number, bands: readonly Band[] = [], clear = 0): number[] | null {
  const { chipH: h, chipGap: gap } = FIT;
  const top = 1;
  const bottom = height - 1;
  const closed = (tops: readonly number[]) => bands.some(({ lo, hi }) => {
    for (let y = Math.ceil(lo); y <= hi; y++) if (!tops.some((t) => y > t - clear && y < t + h + clear)) return false;
    return true;
  });
  const tops: number[] = [];
  let next = top;
  for (const w of want) {
    let t = Math.max(w - h / 2, next);
    while (t + h <= bottom && closed([...tops, t])) t++;
    tops.push(t);
    next = t + h + gap;
  }
  let limit = bottom;
  for (let i = tops.length - 1; i >= 0; i--) {
    let t = Math.min(tops[i], limit - h);
    const others = tops.filter((_, k) => k < i);
    const below = tops.slice(i + 1);
    while (t >= top && closed([...others, t, ...below])) t--;
    if (t < top) return null;
    tops[i] = t;
    limit = t - gap;
  }
  return closed(tops) ? null : tops;
}

export function columnsPlan(
  width: number, height: number, view: Rect,
  items: readonly { key: string; at: Pt | null }[],
  chosen: readonly PrefPoint[] | null,
): ColumnsPlan | null {
  const { chipW, chipH, chipGap } = FIT;
  if (height < chipH + 2) return null;
  const cardsRoom = chosen ? 2 * (CARD.min + AROUND.gap) : 0;
  const room = width - 2 * (chipW + COLUMNS.lead) - cardsRoom;
  if (room < COLUMNS.minArt) return null;
  const scale = Math.min(height / view.h, room / view.w);
  const art = { x: (width - view.w * scale) / 2, y: (height - view.h * scale) / 2, w: view.w * scale, h: view.h * scale };
  const px = (p: Pt): Pt => ({ x: art.x + (p.x - view.x) * scale, y: art.y + (p.y - view.y) * scale });
  const right = art.x + art.w + COLUMNS.lead;
  const left = art.x - COLUMNS.lead - chipW;

  // The preferences: cards outside the columns, each arrow turning level just before its column.
  let around: ColumnsPlan['around'];
  const bands: Record<'L' | 'R', Band[]> = { L: [], R: [] };
  if (chosen) {
    const card = cardWidth(Math.min(left, width - (right + chipW)));
    if (card === null) return null;
    const at = new Map(chosen.map((c) => [c.key, px(c)]));
    const stacked = stackCards(height, chosen.map((c) => ({ key: c.key, side: c.side, y: at.get(c.key)!.y })));
    const cardX = (side: 'L' | 'R') => (side === 'R' ? right + chipW + AROUND.gap : left - AROUND.gap - card);
    const cards: PrefCard[] = stacked.cards.map((c) => {
      const x = cardX(c.side);
      const level = c.y + CARD.h / 2;
      bands[c.side].push({ lo: level - REACH, hi: level + REACH });
      return {
        key: c.key, side: c.side, x, y: c.y, at: at.get(c.key)!,
        bend: { x: c.side === 'R' ? right - COLUMNS.turn : left + chipW + COLUMNS.turn, y: level },
        tip: { x: c.side === 'R' ? x : x + card, y: level },
      };
    });
    around = { card, cards, hidden: stacked.hidden, more: stacked.more ? { x: cardX(stacked.more), y: height - CARD.h } : null };
  }

  const middle = art.x + art.w / 2;
  const points = items.map((i) => ({ key: i.key, at: i.at ? px(i.at) : null }));
  type P = (typeof points)[number];
  const holds = Math.floor((height - 2 + chipGap) / (chipH + chipGap));
  const off = (p: P) => (p.at ? p.at.x - middle : 0);
  const sided = (p: P) => Math.abs(off(p)) > art.w * COLUMNS.middle;
  const wantY = (p: P) => p.at?.y ?? height;

  const place = (page: readonly P[], keepOffLines: boolean): ChipPlace[] | null => {
    const side: Record<'L' | 'R', P[]> = { L: [], R: [] };
    for (const p of page) if (sided(p)) side[off(p) > 0 ? 'R' : 'L'].push(p);
    for (const p of page) if (!sided(p)) side[side.R.length <= side.L.length ? 'R' : 'L'].push(p);
    // A column with more than it holds gives its middle-most to the other.
    for (const [from, to] of [['R', 'L'], ['L', 'R']] as const) {
      while (side[from].length > holds && side[to].length < holds) {
        const i = side[from].reduce((best, p, j) => (Math.abs(off(p)) < Math.abs(off(side[from][best])) ? j : best), 0);
        side[to].push(...side[from].splice(i, 1));
      }
    }
    const out = new Map<string, ChipPlace>();
    for (const s of ['R', 'L'] as const) {
      const list = [...side[s]].sort((a, b) => wantY(a) - wantY(b));
      const tops = stackColumn(list.map(wantY), height, keepOffLines ? bands[s] : [], AROUND.clear);
      if (!tops) return null;
      list.forEach((p, i) => out.set(p.key, { key: p.key, x: s === 'R' ? right : left, y: tops[i], at: p.at }));
    }
    // In the template's order (Tab and Enter).
    return page.map((p) => out.get(p.key)!);
  };

  // An arrow may end anywhere along its card's edge (REACH of its middle): through a gap of its column, the nearest to the middle.
  const routed = (pages: readonly ChipPlace[][]): PrefCard[] | null => {
    const cards = around?.cards ?? [];
    const out: PrefCard[] = [];
    for (const c of cards) {
      const x = c.side === 'R' ? right : left;
      const boxes = pages.flat().filter((b) => b.x === x);
      const free = (y: number) => !boxes.some((b) => y > b.y - AROUND.clear && y < b.y + chipH + AROUND.clear);
      // Whole pixels, as stackColumn counts the bands.
      const mid = Math.round(c.tip.y);
      let y: number | null = null;
      for (let d = 0; d <= REACH && y === null; d++) y = free(mid - d) && mid - d >= c.tip.y - REACH ? mid - d : free(mid + d) && mid + d <= c.tip.y + REACH ? mid + d : null;
      if (y === null) return null;
      out.push({ ...c, bend: { ...c.bend, y }, tip: { ...c.tip, y } });
    }
    return out;
  };
  const done = (size: number, pages: ChipPlace[][], cards?: PrefCard[]): ColumnsPlan => ({
    size, pages, art, scale, columns: { left, right }, around: around && { ...around, cards: cards ?? around.cards },
  });

  // The fewest pages the boxes need. With the preferences, every arrow goes round the boxes at that size, or the
  // preferences go around the thobe instead (null: aroundPlan) -- never an arrow under a box (golden 23), and the
  // cards never cost a page.
  for (const size of pageSizes(points.length)) {
    const placed = pagesOf(points, size).map((page) => place(page, false));
    if (!placed.every((p) => p)) continue;
    if (!chosen?.length) return done(size, placed as ChipPlace[][]);
    const off = pagesOf(points, size).map((page) => place(page, true));
    const cards = off.every((p) => p) ? routed(off as ChipPlace[][]) : null;
    return cards ? done(size, off as ChipPlace[][], cards) : null;
  }
  return null;
}
