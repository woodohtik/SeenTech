/**
 * «رسومي» (seen-figure-measures-on-thobe-task.md): every measurement's box on the thobe itself, the length on the
 * length and the shoulder on the shoulder, and on a computer the preferences as buttons on both sides of it.
 *
 * Edge to edge: the right buttons, the thobe, the left buttons. A box goes on its point; one that would sit on
 * another takes the nearest free place, up or down before aside (compactFit.placeChips). The boxes start within the
 * thobe's own rectangle; only when that has no place the zone opens a step, half a box past it at the most -- so a
 * box's middle is always on the thobe. Still none: the measurements are shown nine at a time, then fewer. They never
 * go to columns beside the thobe.
 *
 * A button's width (seen-pref-shape-cards-task.md, phase 2): the thobe and the zone are counted with the narrowest
 * one (118), so a wider one never draws the thobe smaller nor shows the measurements fewer at a time; then it is as
 * wide as the stage has beside that zone, 150 at the most, a step (8px) at a time. Pure, so all of it is tested.
 */
import { CARD, chipBox, FIT, pagesOf, pageSizes, placeChips, stackCards, type ChipBox, type ChipPlace, type PrefCard, type PrefPoint, type Pt, type Rect } from './compactFit';

export const AROUND = {
  /** Between the measurements' zone and a column of buttons. */
  gap: 22,
  /** How far past the thobe a box may reach, in boxes a side, a step at a time. */
  widen: [0, 0.25, 0.5],
  /** A button's width, a step at a time from CARD.w down to CARD.min. */
  narrow: 8,
} as const;

/** The widest button the stage has on each side of a zone `zone` wide: CARD.w, or narrower by steps, CARD.min at the least. */
export function cardBeside(width: number, zone: number): number {
  for (let card = CARD.w; card > CARD.min; card -= AROUND.narrow) if (width - 2 * (card + AROUND.gap) >= zone) return card;
  return CARD.min;
}

export interface ChipsPlan {
  /** The measurements on the drawing at a time, and each page's boxes. */
  size: number;
  pages: ChipPlace[][];
  box: ChipBox;
  /** What was in the boxes' way (the scissors marks) is kept; false: it gave way to them. */
  marks: boolean;
  /** The measurements' zone: its two edges. */
  zone: { left: number; right: number };
}

/**
 * The boxes on a garment drawn at `art` in a stage `width` x `height`. `points`: each measurement's place in the
 * stage (null: none on the drawing); `box`: their size; `taken`: what they keep clear of while all still show (the
 * scissors marks).
 * null: no place for even one.
 */
export function chipsOnArt(points: readonly { key: string; at: Pt | null }[], width: number, height: number, art: Rect, taken: readonly Rect[] = [], box: ChipBox = chipBox(art.h)): ChipsPlan | null {
  const sizes = pageSizes(points.length).filter((size) => !box.small || size <= FIT.pillMost);
  for (const size of sizes) {
    for (const marks of taken.length ? [true, false] : [false]) {
      for (const step of AROUND.widen) {
        const left = Math.max(0, art.x - box.w * step);
        const right = Math.min(width, art.x + art.w + box.w * step);
        const room = { left, right, top: art.y - box.h * step, bottom: art.y + art.h + box.h * step, size: box };
        const pages = pagesOf(points, size).map((page) => placeChips(page, width, height, marks ? taken : [], room));
        if (pages.every((p) => p)) return { size, pages: pages as ChipPlace[][], box, marks, zone: { left, right } };
      }
    }
  }
  return null;
}

export interface AroundPlan extends ChipsPlan {
  /** The drawing's box in the stage, and its scale. */
  art: Rect;
  scale: number;
  /** A button's width. */
  card: number;
  cards: PrefCard[];
  /** The preferences with no button, and where the one that opens them all goes. */
  hidden: number;
  more: Pt | null;
}

/**
 * The stage `width` x `height` with the preferences around the thobe. `view`: the part of the drawing's canvas shown;
 * `items`: each measurement's point on that canvas; `prefs`: every preference offered. null: the stage has no room
 * for the two columns and a box between them.
 */
export function aroundPlan(
  width: number, height: number, view: Rect,
  items: readonly { key: string; at: Pt | null }[],
  prefs: readonly PrefPoint[],
): AroundPlan | null {
  const room = width - 2 * (CARD.min + AROUND.gap);
  if (room < FIT.chipW + 2 || height < FIT.chipH + 3) return null;
  const scale = Math.min(height / view.h, room / view.w);
  const art = { x: (width - view.w * scale) / 2, y: (height - view.h * scale) / 2, w: view.w * scale, h: view.h * scale };
  const px = (p: Pt): Pt => ({ x: art.x + (p.x - view.x) * scale, y: art.y + (p.y - view.y) * scale });
  // The boxes are placed between the two columns; their places are counted from its left edge, then put in the stage.
  const off = (width - room) / 2;
  const chips = chipsOnArt(items.map((i) => ({ key: i.key, at: i.at ? { ...px(i.at), x: px(i.at).x - off } : null })), room, height, { ...art, x: art.x - off });
  if (!chips) return null;
  const pages = chips.pages.map((page) => page.map((c) => ({ ...c, x: c.x + off, at: c.at && { x: c.at.x + off, y: c.at.y } })));
  const left = chips.zone.left + off;
  const right = chips.zone.right + off;
  const card = cardBeside(width, 2 * Math.max(width / 2 - left, right - width / 2));
  const beside = (side: 'L' | 'R') => (side === 'R' ? right + AROUND.gap : left - AROUND.gap - card);
  const stacked = stackCards(height, prefs.map((c) => ({ key: c.key, side: c.side, chosen: c.chosen, y: px(c).y })));
  return {
    ...chips, pages, zone: { left, right }, art, scale, card, hidden: stacked.hidden,
    cards: stacked.cards.map((c) => ({ ...c, x: beside(c.side) })),
    more: stacked.more ? { x: beside(stacked.more), y: height - CARD.h } : null,
  };
}
