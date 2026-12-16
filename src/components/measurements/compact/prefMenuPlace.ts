/** The list's least width, its distance from its button, and from the window's edges. */
export const MENU = { w: 176, gap: 4, edge: 8 } as const;

/**
 * Where a preference's list goes (seen-figure-measures-on-thobe-task.md, item 5): under its button, from its left
 * edge; over it when there is no room under it; with room on neither side, on the larger one, as high as that
 * (the list then scrolls inside). Never off the window, never over its button.
 */
export function menuPlace(
  anchor: { left: number; top: number; bottom: number }, size: { w: number; h: number }, view: { w: number; h: number },
): { left: number; top: number; maxHeight: number } {
  const { gap, edge } = MENU;
  const left = Math.max(edge, Math.min(anchor.left, view.w - size.w - edge));
  const under = view.h - edge - (anchor.bottom + gap);
  const over = anchor.top - gap - edge;
  if (size.h <= under || under >= over) return { left, top: anchor.bottom + gap, maxHeight: Math.max(0, under) };
  return { left, top: anchor.top - gap - Math.min(size.h, over), maxHeight: over };
}
