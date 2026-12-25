/** A box on screen, in px. */
export interface Box { top: number; left: number; width: number; height: number }

const GAP = 12;
export const PHONE_MAX = 640;

/**
 * The space the shell's sidebar and the phone's bars leave (they are z 40, over the card): a sidebar (taller than
 * half the screen) takes its side, a bar its edge. Golden 39 found the card under both, «تخطي الدليل» unpressable.
 */
export function freeArea(view: { width: number; height: number }, chrome: Box[]): Box {
  let top = 0; let left = 0; let right = view.width; let bottom = view.height;
  for (const c of chrome) {
    if (c.width <= 0 || c.height <= 0) continue;
    if (c.height > view.height / 2 && c.width < view.width / 2) {
      if (c.left + c.width / 2 < view.width / 2) left = Math.max(left, c.left + c.width);
      else right = Math.min(right, c.left);
    } else if (c.top + c.height / 2 < view.height / 2) top = Math.max(top, c.top + c.height);
    else bottom = Math.min(bottom, c.top);
  }
  return { top, left, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
}

/**
 * Where the guide's card goes (seen-first-order-guide-task.md, question 3): on a computer beside the place it points
 * at -- under it when there is room, else over it, else docked at the bottom; on a phone docked at the bottom at the
 * screen's width, at the top when it would cover the place. Never under the «مبروك» card (`avoidTop`: its bottom),
 * and inside `area` (freeArea: clear of the sidebar and the phone's bars).
 */
export function placeCard(target: Box | null, card: { width: number; height: number }, view: { width: number; height: number }, avoidTop = 0, area: Box = { top: 0, left: 0, width: view.width, height: view.height }): { top: number; left: number; width: number } {
  const phone = view.width < PHONE_MAX;
  const width = phone ? area.width - GAP * 2 : Math.min(360, area.width - GAP * 2);
  const floor = Math.max(area.top + GAP, avoidTop + GAP);
  const ceiling = area.top + area.height - GAP;
  const docked = (top: boolean) => ({ top: top ? floor : ceiling - card.height, left: area.left + GAP, width });
  if (phone || !target) {
    const bottom = docked(false);
    const covers = !!target && target.top + target.height > bottom.top && target.top < bottom.top + card.height;
    return covers ? docked(true) : bottom;
  }
  const left = Math.min(Math.max(area.left + GAP, target.left + target.width / 2 - width / 2), area.left + area.width - width - GAP);
  const below = target.top + target.height + GAP;
  if (below + card.height <= ceiling) return { top: Math.max(below, floor), left, width };
  const above = target.top - GAP - card.height;
  if (above >= floor) return { top: above, left, width };
  return { ...docked(false), left: area.left + area.width - width - GAP };
}
