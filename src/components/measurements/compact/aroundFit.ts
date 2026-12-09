/**
 * «رسومي» on a computer (seen-piece-measure-fit-screen-task.md, phase 3-أ,
 * the update of 8 December): the piece's preferences go around the same thobe
 * its measurements are typed on -- no box of their own beside it.
 *
 * Edge to edge: the right cards, the measurements' zone with the thobe in its
 * middle, the left cards. The two columns keep to the zone (22px), not to the
 * stage's edges, so the arrows stay short. The cards are placed first; then
 * each measurement's box takes the nearest free place to its point that
 * covers no preference's dot, has no arrow under it, and sits on no other
 * box. When there is none, the zone widens a step (0.6, then 1.1, then 1.8
 * of a box on each side) and the boxes are placed again; after the last step
 * the measurements are shown fewer at a time (question 2), so a crowded
 * thobe is never spread over the whole stage with lines across it.
 *
 * A card's width (seen-pref-shape-cards-task.md, phase 2): the thobe and the
 * zone are counted with the narrowest card (118), so a wider card never draws
 * the thobe smaller nor shows the measurements fewer at a time; then the card
 * is as wide as the stage has beside that zone, 150 at the most, a step (8px)
 * at a time. The cards' inner edges -- where the arrows end -- are on the
 * zone, so the measurements' boxes are the same whatever the card's width.
 * Pure, so all of that is counted here and tested.
 */
import { CARD, FIT, pagesOf, pageSizes, placeChips, prefCard, stackCards, type ChipPlace, type Line, type PrefCard, type PrefPoint, type Pt, type Rect } from './compactFit';

export const AROUND = {
  /** Between the measurements' zone and a column of cards. */
  gap: 22,
  /** The square around a preference's dot that no measurement's box covers. */
  dot: 22,
  /** The room kept between a box and an arrow. */
  clear: 4,
  /** The zone beside the thobe, in boxes a side, a step at a time. */
  widen: [0.6, 1.1, 1.8],
  /** A step aside against a step up or down: the nearest place in every direction. */
  aside: 0.8,
  /** A card's width, a step at a time from CARD.w down to CARD.min. */
  narrow: 8,
} as const;

/** The widest card the stage has on each side of a zone `zone` wide: CARD.w, or narrower by steps, CARD.min at the least. */
export function cardBeside(width: number, zone: number): number {
  for (let card = CARD.w; card > CARD.min; card -= AROUND.narrow) if (width - 2 * (card + AROUND.gap) >= zone) return card;
  return CARD.min;
}

export interface AroundPlan {
  /** The measurements on the drawing at a time, and each page's boxes. */
  size: number;
  pages: ChipPlace[][];
  /** The drawing's box in the stage, and its scale. */
  art: Rect;
  scale: number;
  /** The measurements' zone: its two edges. */
  zone: { left: number; right: number };
  /** A card's width. */
  card: number;
  cards: PrefCard[];
  /** The chosen preferences with no card, and where the button that opens them all goes. */
  hidden: number;
  more: Pt | null;
}

/**
 * The stage `width` x `height` with the cards around the thobe. `view`: the
 * part of the drawing's canvas shown; `items`: each measurement's point on
 * that canvas (null: no place there); `chosen`: the chosen preferences'.
 * null: the stage has no room for the columns and a box between them.
 */
export function aroundPlan(
  width: number, height: number, view: Rect,
  items: readonly { key: string; at: Pt | null }[],
  chosen: readonly PrefPoint[],
): AroundPlan | null {
  const room = width - 2 * (CARD.min + AROUND.gap);
  if (room < FIT.chipW + 2 || height < FIT.chipH + 3) return null;
  const scale = Math.min(height / view.h, room / view.w);
  const art = { x: (width - view.w * scale) / 2, y: (height - view.h * scale) / 2, w: view.w * scale, h: view.h * scale };
  const px = (p: Pt): Pt => ({ x: art.x + (p.x - view.x) * scale, y: art.y + (p.y - view.y) * scale });
  const at = new Map(chosen.map((c) => [c.key, px(c)]));
  const stacked = stackCards(height, chosen.map((c) => ({ key: c.key, side: c.side, y: at.get(c.key)!.y })));
  const points = items.map((i) => ({ key: i.key, at: i.at ? px(i.at) : null }));

  for (const size of pageSizes(points.length)) {
    let last = -1;
    for (const step of AROUND.widen) {
      const zone = Math.min(room, art.w + 2 * FIT.chipW * step);
      if (zone === last) continue;
      last = zone;
      const left = (width - zone) / 2;
      const right = left + zone;
      const card = cardBeside(width, zone);
      const cards = stacked.cards.map((c) => prefCard(c.key, c.side, c.side === 'R' ? right + AROUND.gap : left - AROUND.gap - card, c.y, card, at.get(c.key)!));
      const dots: Rect[] = cards.map((c) => ({ x: c.at.x - AROUND.dot / 2, y: c.at.y - AROUND.dot / 2, w: AROUND.dot, h: AROUND.dot }));
      const lines: Line[] = cards.flatMap((c) => [[c.at, c.bend], [c.bend, c.tip]] as Line[]);
      const pages = pagesOf(points, size).map((page) => placeChips(page, width, height, dots, { left, right, lines, clear: AROUND.clear, aside: AROUND.aside }));
      if (!pages.every((p) => p)) continue;
      const more = stacked.more ? { x: stacked.more === 'R' ? right + AROUND.gap : left - AROUND.gap - card, y: height - CARD.h } : null;
      return { size, pages: pages as ChipPlace[][], art, scale, zone: { left, right }, card, cards, hidden: stacked.hidden, more };
    }
  }
  return null;
}
