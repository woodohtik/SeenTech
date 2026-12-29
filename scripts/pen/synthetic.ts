/**
 * Machine-drawn measurements, to check scripts/pen/accuracy.ts end to end before anyone has
 * written a sample: each digit a hand-like polyline, drawn with a little jitter, slant and size
 * change, laid out as the 40 measurements (the slash, a fraction one over the other, the point).
 * These are not handwriting: the gate is decided by real samples only (seen-measure-pen-task.md).
 */
import type { Stroke } from '../../src/lib/pen/readNumber';
import { PEN_PROMPTS, type PenSampleFile } from '../../src/lib/pen/samples';

/** The digits 1 2 3 in a box 20 wide and 40 tall. */
const DIGITS: Record<string, number[][][]> = {
  0: [Array.from({ length: 17 }, (_, i) => [10 + 9 * Math.sin((i / 16) * 2 * Math.PI), 20 - 19 * Math.cos((i / 16) * 2 * Math.PI)])],
  1: [[[6, 7], [12, 0], [12, 40]]],
  2: [[[2, 8], [6, 2], [14, 1], [18, 7], [16, 16], [2, 40], [19, 40]]],
  3: [[[2, 4], [10, 0], [17, 5], [16, 14], [8, 19], [17, 24], [18, 33], [10, 40], [2, 36]]],
  4: [[[13, 0], [1, 28], [19, 28]], [[14, 14], [14, 40]]],
  5: [[[18, 1], [4, 1], [3, 17], [12, 15], [18, 22], [18, 32], [10, 40], [2, 36]]],
  6: [[[16, 2], [8, 6], [3, 18], [3, 32], [10, 40], [17, 34], [17, 26], [10, 21], [3, 26]]],
  7: [[[1, 1], [19, 1], [8, 40]]],
  8: [[[10, 19], [3, 12], [4, 4], [10, 0], [16, 4], [17, 12], [10, 19], [3, 27], [3, 35], [10, 40], [17, 35], [17, 27], [10, 19]]],
  9: [[[17, 10], [12, 2], [5, 3], [2, 10], [6, 17], [13, 17], [17, 10], [17, 24], [14, 40]]],
};

/** A seeded random, so a run is the same run every time. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

/** Points every ~2px along a polyline, as a pen gives them. */
function dense(pts: number[][]): number[][] {
  const out: number[][] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2));
    for (let k = 1; k <= n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  return out;
}

function drawDigit(d: string, x: number, y: number, h: number, r: () => number): Stroke[] {
  const s = (h / 40) * (0.92 + r() * 0.16), slant = (r() - 0.5) * 0.25, j = () => (r() - 0.5) * 1.6;
  return DIGITS[d].map((st) => dense(st.map(([px, py]) => [x + px * s + (40 - py) * s * slant, y + py * s]))
    .map(([px, py]) => [Math.round((px + j()) * 10) / 10, Math.round((py + j()) * 10) / 10]));
}

/** One measurement, written as the prompt asks. */
export function drawMeasurement(text: string, form: string, r: () => number): Stroke[] {
  const out: Stroke[] = [];
  let x = 10;
  const digits = (str: string, y: number, h: number) => { for (const d of str) { out.push(...drawDigit(d, x, y, h, r)); x += h * 0.62 + r() * 4; } };
  const [whole, frac] = text.split(' ');
  if (form === 'decimal') {
    const [a, b] = whole.split('.');
    digits(a, 10, 40);
    out.push([[x, 48], [x + 2, 49]]);
    x += 8;
    digits(b, 10, 40);
  } else if (form === 'stacked') {
    digits(whole, 10, 40);
    const [n, d] = frac.split('/');
    x += 10;
    const x0 = x;
    digits(n, 8, 17);
    x = x0;
    digits(d, 33, 17);
    out.push(dense([[x0 - 4, 30], [x0 + 20, 30]]));
  } else {
    digits(whole, 10, 40);
    if (frac) {
      const [n, d] = frac.split('/');
      x += 12;
      digits(n, 10, 40);
      out.push(dense([[x + 12, 8], [x, 50]]));
      x += 18;
      digits(d, 10, 40);
    }
  }
  return out;
}

/** Three machine «writers», the 40 each, in 1 2 3. */
export function syntheticFiles(): PenSampleFile[] {
  return [1, 2, 3].map((w) => {
    const r = rng(w * 7919);
    return {
      version: 1, set: 'w', writer: `آلي ${w}`, at: '2026-12-26T00:00:00Z', device: { pointer: 'synthetic', width: 0, height: 0 },
      samples: PEN_PROMPTS.map((p) => ({ id: p.id, strokes: drawMeasurement(p.text, p.form, r) })),
    };
  });
}
