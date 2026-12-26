/**
 * Reading a measurement written with a pen (seen-measure-pen-task.md). Moved from the mockup
 * (docs/tasks/reference/seen-measure-pen-mockup.html, `PEN.read`) as it was; only the digit
 * classifier is handed in (`classify`), so the browser gives it the network (./digits.ts) and a
 * test gives it a stub.
 *
 * The strokes are split into digits, a slash, a decimal point or a fraction written one over the
 * other; each digit is classified; the reading is the text («58 1/2»), the probability of its
 * least sure digit, and the other readings of that digit -- what to ask with when it is not sure.
 * Nothing here keeps or sends the ink.
 */

/** A point of a stroke in CSS pixels: x, y (and the time, which the reader does not use). */
export type Point = number[];
export type Stroke = Point[];
/** «w»: the digits 1 2 3; «a»: ١ ٢ ٣. One set at a time -- «٥» looks like a zero, «٦» like a 7. */
export type DigitSet = 'w' | 'a';
export interface Guess { d: number; p: number }
/** The digits a group of strokes may be, the likeliest first. */
export type Classify = (set: DigitSet, strokes: Stroke[]) => Guess[];
export interface Reading { text: string; p: number; alts: string[] }

export interface Box { x: number; y: number; w: number; h: number; r: number; b: number; cx: number; cy: number }

export function strokesBox(ss: Stroke[]): Box {
  let a = 1e9, b = 1e9, c = -1e9, d = -1e9;
  for (const s of ss) for (const [x, y] of s) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); }
  return { x: a, y: b, w: c - a, h: d - b, r: c, b: d, cx: (a + c) / 2, cy: (b + d) / 2 };
}

const len = (s: Stroke) => s.reduce((t, p, i) => (i ? t + Math.hypot(p[0] - s[i - 1][0], p[1] - s[i - 1][1]) : 0), 0);

/** Straight? And its lean from upright, in degrees (+ leans right, as «/»). */
function straight(s: Stroke): { lean: number; len: number } | null {
  const a = s[0], z = s[s.length - 1], d = Math.hypot(z[0] - a[0], z[1] - a[1]);
  if (d < 6 || d / len(s) < 0.93) return null;
  const [t, b] = a[1] < z[1] ? [a, z] : [z, a];
  return { lean: (Math.atan2(t[0] - b[0], b[1] - t[1]) * 180) / Math.PI, len: d };
}

type Token = { x: number; r?: Guess[]; sl?: 1; dot?: 1 };

export function createPenReader(classify: Classify) {
  const box = strokesBox;
  function read(strokes: Stroke[], set: DigitSet): Reading {
    const all = box(strokes), H = Math.max(...strokes.map((s) => box([s]).h), 8);
    const small = (s: Stroke) => { const b = box([s]); return Math.max(b.w, b.h) < Math.max(5, H * 0.2); };
    const dots = strokes.filter((s) => (small(s) && strokes.some((o) => o !== s && !small(o))) || (set === 'a' && small(s)));
    let rest = strokes.filter((s) => !dots.includes(s));

    // A fraction written one over the other: a flat line with something over it and under it.
    for (const s of rest) {
      const k = straight(s), b = box([s]);
      if (!k || b.w < 14 || b.h > b.w * 0.35) continue;
      const over = rest.filter((o) => { const q = box([o]); return o !== s && q.cx > b.x - 6 && q.cx < b.r + 6 && q.b < b.cy + 4 && q.h > 8; });
      const un = rest.filter((o) => { const q = box([o]); return o !== s && q.cx > b.x - 6 && q.cx < b.r + 6 && q.y > b.cy - 4 && q.h > 8; });
      if (over.length && un.length && box(over).b <= b.cy + 4 && box(un).y >= b.cy - 4) {
        const left = rest.filter((o) => o !== s && !over.includes(o) && !un.includes(o));
        const n = read(over, set), d = read(un, set), w = left.length ? read(left, set) : { text: '', p: 1, alts: [] };
        return { text: (w.text ? `${w.text} ` : '') + n.text + '/' + d.text, p: Math.min(n.p, d.p, w.p), alts: [] };
      }
    }

    // The slash: a leaning line of its own, that starts no digit.
    const slash = rest.filter((s) => {
      const k = straight(s);
      if (!k || k.lean < 14 || k.lean > 70 || k.len < H * 0.55) return false;
      const b = box([s]);
      const L = rest.some((o) => o !== s && box([o]).cx < b.cx), R = rest.some((o) => o !== s && box([o]).cx > b.cx + 2);
      if (!L || !R) return false;
      // Crossing another stroke deep inside it (the stem of a 4 or a 7) is that digit's.
      return !rest.some((o) => {
        if (o === s) return false;
        const q = box([o]);
        const ov = Math.min(q.r, b.r) - Math.max(q.x, b.x);
        return ov > 0.75 * Math.min(b.w, q.w) && Math.min(q.b, b.b) - Math.max(q.y, b.y) > 0.3 * b.h;
      });
    });
    const sl = slash.sort((a, b) => straight(b)!.lean - straight(a)!.lean)[0];
    rest = rest.filter((s) => s !== sl);

    const groups: Stroke[][] = [];
    for (const s of rest.map((st) => ({ s: st, b: box([st]) })).sort((a, b) => a.b.x - b.b.x)) {
      const g = groups.find((gr) => {
        const q = box(gr);
        const ov = Math.min(q.r, s.b.r) - Math.max(q.x, s.b.x);
        const gap = Math.max(s.b.x - q.r, q.x - s.b.r);
        const flat = s.b.h < H * 0.28 || box(gr).h < H * 0.28;
        const inside = (a: Box, b: Box) => a.w < H * 0.22 && a.cx > b.x + b.w * 0.15 && a.cx < b.r + 1 && b.w > H * 0.3;
        return ov > 0.35 * Math.min(Math.max(q.w, 6), Math.max(s.b.w, 6)) || inside(s.b, q) || inside(q, s.b) || (flat && gap < H * 0.12);
      });
      if (g) g.push(s.s); else groups.push([s.s]);
    }
    const toks: Token[] = groups.map((g) => ({ x: box(g).cx, r: classify(set, g) }));
    if (sl) toks.push({ x: box([sl]).cx, sl: 1 });
    for (const d of dots) {
      const b = box([d]);
      if (set === 'a') toks.push({ x: b.cx, r: [{ d: 0, p: 0.97 }] });
      else if (b.cy > all.y + all.h * 0.55 && toks.some((t) => t.x < b.cx)) toks.push({ x: b.cx, dot: 1 });
    }
    toks.sort((a, b) => a.x - b.x);

    const build = (t: Token[]) => {
      const k = t.findIndex((x) => x.sl);
      let o = '';
      t.forEach((x, i) => {
        if (x.sl) o += '/';
        else if (x.dot) o += '.';
        else { if (k > 0 && i === k - 1 && o) o += ' '; o += x.r![0].d; }
      });
      return o;
    };
    const ds = toks.filter((t) => t.r);
    if (!ds.length) return { text: '', p: 0, alts: [] };
    const text = build(toks), p = Math.min(...ds.map((t) => t.r![0].p));
    const alts: string[] = [];
    const weak = [...ds].sort((a, b) => a.r![0].p - b.r![0].p)[0];
    for (const c of weak.r!.slice(1, 3)) {
      if (c.p > 0.03) { const keep = weak.r; weak.r = [c]; alts.push(build(toks)); weak.r = keep; }
    }
    return { text, p, alts };
  }
  return read;
}

/** As src/utils/measurementUnits.ts: parse, then the nearest quarter. Null when it is not a measurement. */
export function penNumber(t: string): number | null {
  const m = /^(\d+(?:\.\d+)?)?\s*(?:(\d+)\/(\d+))?$/.exec(t.trim());
  if (!m || (!m[1] && !m[2])) return null;
  let v = +(m[1] || 0);
  if (m[2]) { if (!(+m[3] > +m[2])) return null; v += +m[2] / +m[3]; }
  return Math.round(v * 4) / 4;
}

/** A quarter shown with its glyph: 58½. */
export function penShow(v: number): string {
  const w = Math.floor(v), q = ({ 0.25: '¼', 0.5: '½', 0.75: '¾' } as Record<number, string>)[v - w] || '';
  return q ? (w ? `${w}${q}` : q) : String(w);
}

/**
 * What the field does with a reading (the mockup's `done`): set the number, ask «أي رقم كتبت؟»
 * with the readings it could be, or say it could not read. It never sets a number it is not sure
 * of when there is another reading to offer. `max` is the mockup's 100 (inches); see the task.
 */
export type PenDecision = { kind: 'set'; value: number } | { kind: 'ask'; options: number[] } | { kind: 'unread' };

export function penDecision(r: Reading, max = 100): PenDecision {
  const ok = (x: number | null): x is number => x != null && x > 0 && x <= max;
  const v = penNumber(r.text);
  const options = [...new Set([r.text, ...r.alts].map(penNumber).filter(ok))];
  if (!ok(v)) return options.length ? { kind: 'ask', options } : { kind: 'unread' };
  if (r.p < 0.8 && options.length > 1) return { kind: 'ask', options };
  return { kind: 'set', value: v };
}
