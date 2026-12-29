/**
 * The digit network (seen-measure-pen-task.md): a small convolutional net, plain arithmetic --
 * no library, no WASM. Moved from the mockup as it was. Its weights are ./penModel.json (int8,
 * one scale per tensor): «w» reads 1 2 3, «a» reads ١ ٢ ٣. A group of strokes is drawn on a
 * 28 x 28 canvas, centred on its mass as the training digits were, and classified.
 */
import type { Classify, DigitSet, Guess, Stroke } from './readNumber';
import { strokesBox } from './readNumber';

interface Tensor { s: number[]; k: number; v: string }
export type PenModel = Record<DigitSet, Record<'b1' | 'b2' | 'b3' | 'b4' | 'c1' | 'c2' | 'd1' | 'd2', Tensor>>;
type Net = Record<keyof PenModel['w'], Float32Array>;

const unpack = (q: Tensor): Float32Array => {
  const b = atob(q.v), a = new Float32Array(b.length);
  for (let i = 0; i < b.length; i++) { let v = b.charCodeAt(i); if (v > 127) v -= 256; a[i] = v * q.k; }
  return a;
};

function conv(x: Float32Array, s: number, ci: number, w: Float32Array, b: Float32Array, co: number): [Float32Array, number] {
  const o = s - 2, y = new Float32Array(o * o * co);
  for (let r = 0; r < o; r++) for (let c = 0; c < o; c++) for (let k = 0; k < co; k++) {
    let t = b[k];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let q = 0; q < ci; q++) t += x[((r + i) * s + c + j) * ci + q] * w[((i * 3 + j) * ci + q) * co + k];
    y[(r * o + c) * co + k] = t > 0 ? t : 0;
  }
  return [y, o];
}

function pool(x: Float32Array, s: number, n: number): [Float32Array, number] {
  const o = s >> 1, y = new Float32Array(o * o * n);
  for (let r = 0; r < o; r++) for (let c = 0; c < o; c++) for (let k = 0; k < n; k++) {
    y[(r * o + c) * n + k] = Math.max(x[(2 * r * s + 2 * c) * n + k], x[(2 * r * s + 2 * c + 1) * n + k], x[((2 * r + 1) * s + 2 * c) * n + k], x[((2 * r + 1) * s + 2 * c + 1) * n + k]);
  }
  return [y, o];
}

function run(p: Net, kind: DigitSet, img: Float32Array): Guess[] {
  let [x, s] = conv(img, 28, 1, p.c1, p.b1, 8);
  [x, s] = pool(x, s, 8);
  [x, s] = conv(x, s, 8, p.c2, p.b2, 16);
  [x] = pool(x, s, 16);
  const h = new Float32Array(48);
  for (let j = 0; j < 48; j++) { let t = p.b3[j]; for (let i = 0; i < 400; i++) t += x[i] * p.d1[i * 48 + j]; h[j] = t > 0 ? t : 0; }
  const o: number[] = [];
  for (let j = 0; j < 10; j++) { let t = p.b4[j]; for (let i = 0; i < 48; i++) t += h[i] * p.d2[i * 10 + j]; o.push(t); }
  // The Arabic zero is a dot: the reader finds it by its size, never the network.
  if (kind === 'a') o[0] = -1e9;
  const m = Math.max(...o), e = o.map((v) => Math.exp(v - m)), z = e.reduce((a, b) => a + b);
  return e.map((v, d) => ({ d, p: v / z })).sort((a, b) => b.p - a.p);
}

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** The strokes on 28 x 28, the digit 17.6 tall, moved so its centre of mass is the middle (MNIST's way). */
function raster(cx: Ctx, ss: Stroke[]): Float32Array {
  const b = strokesBox(ss), s = 17.6 / Math.max(b.w, b.h, 1);
  const draw = (ox: number, oy: number) => {
    cx.clearRect(0, 0, 28, 28);
    cx.lineWidth = 2.4; cx.lineCap = 'round'; cx.lineJoin = 'round'; cx.strokeStyle = '#000';
    for (const t of ss) {
      cx.beginPath();
      t.forEach(([x, y], i) => { const X = (x - b.cx) * s + ox, Y = (y - b.cy) * s + oy; if (i) cx.lineTo(X, Y); else cx.moveTo(X, Y); });
      if (t.length < 2) cx.lineTo((t[0][0] - b.cx) * s + ox + 0.01, (t[0][1] - b.cy) * s + oy);
      cx.stroke();
    }
    const d = cx.getImageData(0, 0, 28, 28).data, o = new Float32Array(784);
    for (let i = 0; i < 784; i++) o[i] = Math.min(1, d[i * 4 + 3] / 235);
    return o;
  };
  const g = draw(14, 14);
  let m = 0, X = 0, Y = 0;
  g.forEach((v, i) => { m += v; X += v * (i % 28); Y += v * ((i / 28) | 0); });
  const cl = (v: number) => Math.max(-4, Math.min(4, v));
  return draw(14 + cl(13.5 - X / m), 14 + cl(13.5 - Y / m));
}

/** The classifier for createPenReader, on a canvas of its own (a page's, or an OffscreenCanvas). */
export function createDigitClassifier(model: PenModel, canvas?: HTMLCanvasElement | OffscreenCanvas): Classify {
  const nets = {} as Record<DigitSet, Net>;
  for (const k of Object.keys(model) as DigitSet[]) {
    nets[k] = {} as Net;
    for (const n of Object.keys(model[k]) as Array<keyof Net>) nets[k][n] = unpack(model[k][n]);
  }
  const cv = canvas ?? (typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(28, 28) : Object.assign(document.createElement('canvas'), { width: 28, height: 28 }));
  const cx = cv.getContext('2d', { willReadFrequently: true }) as Ctx | null;
  if (!cx) throw new Error('pen: no 2d canvas');
  return (set, strokes) => run(nets[set], set, raster(cx, strokes));
}
