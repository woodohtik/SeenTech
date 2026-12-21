/**
 * Where the chosen options' cards go beside the thobe
 * (seen-thobe-tap-style-prefs-task.md, the update of 7 December). Pure: the
 * cards have one height, so nothing is measured on the page and the "none on
 * another, no two lines crossing" rules are tested, not hoped for.
 */
export const CALLOUT = {
  /** A card's height: two lines of 14px text and its border. */
  cardH: 48,
  /** The space kept between two cards. */
  gap: 6,
  /** The least width of a side's column of cards. */
  sideMin: 150,
  /** Between the drawing and a column. */
  gutter: 16,
} as const;

/** A side's column of `count` cards needs this height. */
export const calloutsHeight = (count: number): number => (count > 0 ? count * CALLOUT.cardH + (count - 1) * CALLOUT.gap : 0);

/** Whether a box `container` px wide has room for the cards on both sides of a drawing `figure` px wide. */
export const calloutsFit = (container: number, figure: number): boolean => container >= figure + 2 * (CALLOUT.sideMin + CALLOUT.gutter);

/**
 * One side's cards, top to bottom in the order of their points (y: the
 * point's height in px): each as near its point as the others allow, none
 * above 0, none below `height` -- the last ones push the others up.
 */
export function stackCallouts(items: readonly { key: string; y: number }[], height: number): { key: string; top: number }[] {
  const { cardH, gap } = CALLOUT;
  const sorted = [...items].sort((a, b) => a.y - b.y);
  const tops: number[] = [];
  let next = 0;
  for (const item of sorted) {
    const top = Math.max(item.y - cardH / 2, next, 0);
    tops.push(top);
    next = top + cardH + gap;
  }
  let limit = Math.max(height, calloutsHeight(sorted.length));
  for (let i = tops.length - 1; i >= 0; i--) {
    tops[i] = Math.min(tops[i], limit - cardH);
    limit = tops[i] - gap;
  }
  return sorted.map((item, i) => ({ key: item.key, top: tops[i] }));
}
