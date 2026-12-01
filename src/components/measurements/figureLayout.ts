/**
 * Where the figure view puts its cards and numbers (seen-measurement-templates-task.md,
 * phase 4b): pure, so the "no card on another" rule is tested, not hoped for.
 */
export interface Rect { x: number; y: number; w: number; h: number }

export const rectsOverlap = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/**
 * One side's cards, each as close to its part (target: the part's height) as
 * the others allow: in the order of their parts, at least `gap` apart, never
 * above the top. A column longer than the drawing simply runs on below it.
 */
export function stackCards(items: readonly { key: string; target: number }[], cardHeight: number, gap: number): { key: string; top: number }[] {
  const sorted = [...items].sort((a, b) => a.target - b.target);
  const out: { key: string; top: number }[] = [];
  let nextFree = 0;
  for (const item of sorted) {
    const top = Math.max(0, item.target - cardHeight / 2, nextFree);
    out.push({ key: item.key, top });
    nextFree = top + cardHeight + gap;
  }
  return out;
}

/**
 * Numbers on the drawing (a phone): any two closer than `minDist` are pushed
 * apart along the line between them (up and down when on the same spot),
 * until none are -- each keeps its whole hit area.
 */
export function spreadPoints<T extends { key: string; x: number; y: number }>(points: readonly T[], minDist: number): T[] {
  const p = points.map((q) => ({ ...q }));
  for (let round = 0; round < 500; round++) {
    let moved = false;
    for (let i = 0; i < p.length; i++) {
      for (let j = i + 1; j < p.length; j++) {
        let dx = p[j].x - p[i].x;
        let dy = p[j].y - p[i].y;
        let d = Math.hypot(dx, dy);
        if (d >= minDist) continue;
        if (d < 0.001) { dx = 0; dy = 1; d = 1; }
        const push = (minDist - d) / 2 + 0.01;
        p[i].x -= (dx / d) * push; p[i].y -= (dy / d) * push;
        p[j].x += (dx / d) * push; p[j].y += (dy / d) * push;
        moved = true;
      }
    }
    if (!moved) break;
  }
  return p;
}
