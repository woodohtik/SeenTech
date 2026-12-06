/**
 * Where the figure view puts its boxes and numbers (seen-measurement-templates-task.md,
 * phase 4b; seen-figure-template-thobe-redesign-task.md, phase 2): pure, so
 * the "no box on another" rule is tested, not hoped for.
 */
export interface Rect { x: number; y: number; w: number; h: number }

export const rectsOverlap = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** The space kept between two boxes on the thobe. */
export const CHIP_GAP = 6;

/**
 * A box's size on the thobe from its name (the task: 104 to 150 wide, about
 * 54 high; the name is never cut -- a longer one takes a second line). The
 * box is drawn at this width, so the layout and the screen agree.
 */
export function chipSize(label: string): { w: number; h: number; lines: number } {
  const want = Math.round(44 + label.length * 7);
  const w = Math.min(150, Math.max(104, want));
  const lines = Math.max(1, Math.ceil((want - 44) / (150 - 44)));
  return { w, h: 54 + (lines - 1) * 18, lines };
}

export interface ChipItem { key: string; x: number; y: number; w: number; h: number; /** 0 basic, 1 advanced, 2 library, 3 a shop's own: the higher moves first. */ priority: number }
export interface PlacedChip extends ChipItem { fromX: number; fromY: number; /** Moved more than 12px from its part: a dotted lead back to it. */ lead: boolean }

/**
 * The boxes on the thobe (x, y: centres, in px), none on another nor closer
 * than CHIP_GAP: the most important stay where the table puts them, and each
 * of the rest takes the nearest free place on the canvas (up and down before
 * sideways at the same distance). Deterministic.
 */
export function placeChips(items: readonly ChipItem[], bounds: { w: number; h: number }, gap: number = CHIP_GAP, reserved: readonly Rect[] = []): PlacedChip[] {
  const order = items.map((it, i) => ({ it, i })).sort((a, b) => a.it.priority - b.it.priority || a.i - b.i);
  const placed: PlacedChip[] = [];
  // `reserved` (x, y: centres): places no box takes -- the thobe's part marks (seen-thobe-tap-style-prefs-task.md).
  const taken = () => [...reserved, ...placed];
  const clear = (x: number, y: number, w: number, h: number) =>
    taken().every((q) => !rectsOverlap(
      { x: x - w / 2 - gap / 2, y: y - h / 2 - gap / 2, w: w + gap, h: h + gap },
      { x: q.x - q.w / 2 - gap / 2, y: q.y - q.h / 2 - gap / 2, w: q.w + gap, h: q.h + gap },
    ));
  const inside = (v: number, half: number, max: number) => Math.min(Math.max(v, half), Math.max(half, max - half));
  for (const { it } of order) {
    const x0 = inside(it.x, it.w / 2, bounds.w);
    const y0 = inside(it.y, it.h / 2, bounds.h);
    let at = { x: x0, y: y0 };
    if (!clear(x0, y0, it.w, it.h)) {
      // The nearest free place anywhere on the canvas (a 3px grid): straight
      // up, down or sideways may all be taken around the chest and the neck.
      // At the same distance, up and down before sideways.
      let best: { x: number; y: number; cost: number } | null = null;
      for (let y = it.h / 2; y <= bounds.h - it.h / 2; y += 3) {
        for (let x = it.w / 2; x <= bounds.w - it.w / 2; x += 3) {
          const cost = Math.hypot(x - x0, y - y0) + Math.abs(x - x0) * 0.001;
          if (best && cost >= best.cost) continue;
          if (clear(x, y, it.w, it.h)) best = { x, y, cost };
        }
      }
      if (best) at = { x: best.x, y: best.y };
    }
    placed.push({ ...it, x: at.x, y: at.y, fromX: it.x, fromY: it.y, lead: Math.hypot(at.x - it.x, at.y - it.y) > 12 });
  }
  const byKey = new Map(placed.map((q) => [q.key, q]));
  return items.map((it) => byKey.get(it.key)!);
}

/**
 * One side's cards (the dress's figure view, until its own task), each as close to its part (target: the part's height) as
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
