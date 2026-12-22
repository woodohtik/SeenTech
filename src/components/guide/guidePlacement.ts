/** A box on screen, in px. */
export interface Box { top: number; left: number; width: number; height: number }

const GAP = 12;
export const PHONE_MAX = 640;

/**
 * Where the guide's card goes (seen-first-order-guide-task.md, question 3): on a computer beside the place it points
 * at -- under it when there is room, else over it, else docked at the bottom; on a phone docked at the bottom at the
 * screen's width, at the top when it would cover the place. Never under the «مبروك» card (`avoidTop`: its bottom).
 */
export function placeCard(target: Box | null, card: { width: number; height: number }, view: { width: number; height: number }, avoidTop = 0): { top: number; left: number; width: number } {
  const phone = view.width < PHONE_MAX;
  const width = phone ? view.width - GAP * 2 : Math.min(360, view.width - GAP * 2);
  const docked = (top: boolean) => ({ top: top ? Math.max(GAP, avoidTop + GAP) : view.height - card.height - GAP, left: GAP, width });
  if (phone || !target) {
    const bottom = docked(false);
    const covers = !!target && target.top + target.height > bottom.top && target.top < bottom.top + card.height;
    return covers ? docked(true) : bottom;
  }
  const left = Math.min(Math.max(GAP, target.left + target.width / 2 - width / 2), view.width - width - GAP);
  const floor = Math.max(GAP, avoidTop + GAP);
  const below = target.top + target.height + GAP;
  if (below + card.height <= view.height - GAP) return { top: Math.max(below, floor), left, width };
  const above = target.top - GAP - card.height;
  if (above >= floor) return { top: above, left, width };
  return { ...docked(false), left: view.width - width - GAP };
}
