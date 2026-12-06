/**
 * The thobe's five parts as places to press (seen-thobe-tap-style-prefs-task.md,
 * phase 1): each part of STYLE_PARTS has its area on the drawing's 880x1000
 * canvas (ThobeFigureArt) and its mark -- the button that opens it from the
 * keyboard. Drawn in this order, the last on top: the body under the
 * sleeves, the chest and the placket, the neck above them all.
 */
export type StylePartKey = 'neck' | 'chest' | 'sleeve' | 'closure' | 'cutting';

export type ZoneShape =
  | { kind: 'path'; d: string }
  | { kind: 'rect'; x: number; y: number; w: number; h: number; r: number };

export interface StyleZone {
  part: StylePartKey;
  shapes: readonly ZoneShape[];
  /** The mark's centre, on the canvas. */
  mark: { x: number; y: number };
}

const BODY = 'M396,110 C356,121 310,134 270,150 C284,200 286,262 296,310 C288,500 258,760 240,930 Q440,950 640,930 C622,760 592,500 584,310 C594,262 596,200 610,150 C570,134 524,121 484,110 C470,124 455,129 440,129 C425,129 410,124 396,110 Z';

export const STYLE_ZONES: readonly StyleZone[] = [
  { part: 'cutting', shapes: [{ kind: 'path', d: BODY }], mark: { x: 440, y: 720 } },
  {
    part: 'sleeve',
    shapes: [
      { kind: 'path', d: 'M270,150 C204,256 124,384 58,489 L111,522 C172,452 236,376 296,310 C286,262 284,200 270,150 Z' },
      { kind: 'path', d: 'M610,150 C676,256 756,384 822,489 L769,522 C708,452 644,376 584,310 C594,262 596,200 610,150 Z' },
      { kind: 'path', d: 'M90,436 L151,476 L113,526 Q110,529 106,527 L54,494 Q51,491 53,487 Z' },
      { kind: 'path', d: 'M790,436 L729,476 L767,526 Q770,529 774,527 L826,494 Q829,491 827,487 Z' },
      // The shoulders, over the body's top.
      { kind: 'path', d: 'M392,108 C356,119 310,132 268,148 L282,196 L398,158 Z' },
      { kind: 'path', d: 'M488,108 C524,119 570,132 612,148 L598,196 L482,158 Z' },
    ],
    mark: { x: 706, y: 300 },
  },
  {
    part: 'chest',
    shapes: [{ kind: 'rect', x: 300, y: 196, w: 118, h: 112, r: 10 }, { kind: 'rect', x: 462, y: 196, w: 118, h: 112, r: 10 }],
    mark: { x: 528, y: 330 },
  },
  { part: 'closure', shapes: [{ kind: 'rect', x: 418, y: 134, w: 44, h: 334, r: 10 }], mark: { x: 440, y: 496 } },
  { part: 'neck', shapes: [{ kind: 'rect', x: 384, y: 52, w: 112, h: 84, r: 16 }], mark: { x: 522, y: 66 } },
];

type Pt = { x: number; y: number };

/** A path of absolute M, L, C, Q and Z, as a polygon (each curve in 16 steps). */
export function flattenPath(d: string): Pt[] {
  const tokens = d.match(/[MLCQZ]|-?\d*\.?\d+/g) || [];
  const pts: Pt[] = [];
  let i = 0;
  let cmd = '';
  let cur: Pt = { x: 0, y: 0 };
  const num = () => Number(tokens[i++]);
  while (i < tokens.length) {
    if (/[MLCQZ]/.test(tokens[i])) cmd = tokens[i++];
    if (cmd === 'Z') continue;
    if (cmd === 'M' || cmd === 'L') { cur = { x: num(), y: num() }; pts.push(cur); continue; }
    const c1 = { x: num(), y: num() };
    const c2 = cmd === 'C' ? { x: num(), y: num() } : null;
    const end = { x: num(), y: num() };
    for (let s = 1; s <= 16; s++) {
      const t = s / 16, u = 1 - t;
      pts.push(c2
        ? { x: u * u * u * cur.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * end.x, y: u * u * u * cur.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * end.y }
        : { x: u * u * cur.x + 2 * u * t * c1.x + t * t * end.x, y: u * u * cur.y + 2 * u * t * c1.y + t * t * end.y });
    }
    cur = end;
  }
  return pts;
}

function inPolygon(p: Pt, poly: readonly Pt[]): boolean {
  let inside = false;
  for (let a = 0, b = poly.length - 1; a < poly.length; b = a++) {
    const A = poly[a], B = poly[b];
    if ((A.y > p.y) !== (B.y > p.y) && p.x < ((B.x - A.x) * (p.y - A.y)) / (B.y - A.y) + A.x) inside = !inside;
  }
  return inside;
}

const inShape = (p: Pt, s: ZoneShape) =>
  s.kind === 'rect' ? p.x >= s.x && p.x <= s.x + s.w && p.y >= s.y && p.y <= s.y + s.h : inPolygon(p, flattenPath(s.d));

/** The part pressed at a point of the canvas: the top-most area there, or null. */
export function zoneAt(x: number, y: number, zones: readonly StyleZone[] = STYLE_ZONES): StylePartKey | null {
  for (let k = zones.length - 1; k >= 0; k--) if (zones[k].shapes.some((s) => inShape({ x, y }, s))) return zones[k].part;
  return null;
}

/** A mark's square (44x44 on the page), in px of a drawing `width` wide, for the boxes to keep clear of. */
export function markRects(width: number, parts: readonly StylePartKey[]) {
  const scale = width / 880;
  return STYLE_ZONES.filter((z) => parts.includes(z.part)).map((z) => ({ x: z.mark.x * scale, y: z.mark.y * scale, w: 44, h: 44 }));
}
