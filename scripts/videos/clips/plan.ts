/**
 * The help clips' numbers (seen-help-clips-real-task.md, §1), apart from the tools that use them so clips.test.ts
 * holds them: where the fixed cut goes, what is too small to read in it, and the limits of a clip.
 * Everything in CSS pixels of the recorded page (1280 x 640), as the recorder's timeline is.
 */
import { createHash } from 'node:crypto';
import type { Rect } from '../timing';

export const CLIP = {
  width: 720, height: 400, fps: 15, crf: 26,
  maxBytes: 250_000, minS: 6, maxS: 16, totalBytes: 8_000_000,
  /** Steps wider than this are too small to read in 720: the clip is split, or its story shortened. */
  maxSpanPx: 960,
  /** No text of a step under this in the finished 720-wide picture. */
  minTextPx: 11,
  /** The clip starts this long before its first step: the page still, the pointer about to go. */
  leadS: 0.4,
  /** The recording ends with a clear second; the clip keeps 0.4 s of it (it loops, and its last 0.3 s fade). */
  tailCutS: 0.6,
} as const;

const RATIO = CLIP.width / CLIP.height;
const even = (v: number) => Math.round(v / 2) * 2;

export function unionOf(rects: Rect[]): Rect {
  const x0 = Math.min(...rects.map((r) => r.x)); const y0 = Math.min(...rects.map((r) => r.y));
  const x1 = Math.max(...rects.map((r) => r.x + r.w)); const y1 = Math.max(...rects.map((r) => r.y + r.h));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** The cut: every step's spotlight and `pad` around them, widened to 9:5 about their middle, moved inside the page. */
export function cropFor(rects: Rect[], pad: number, view: { width: number; height: number }): { crop: Rect; problems: string[] } {
  const problems: string[] = [];
  if (!rects.length) return { crop: { x: 0, y: 0, w: view.width, h: even(view.width / RATIO) }, problems: ['no spotlight in the clip'] };
  const u = unionOf(rects);
  if (u.w > CLIP.maxSpanPx) problems.push(`the steps span ${Math.round(u.w)} px, wider than ${CLIP.maxSpanPx}: split the clip or shorten its story`);
  let w = u.w + 2 * pad; let h = u.h + 2 * pad;
  if (w / h < RATIO) w = h * RATIO; else h = w / RATIO;
  if (w > view.width) { w = view.width; h = w / RATIO; }
  if (h > view.height) { h = view.height; w = h * RATIO; }
  if (w < u.w || h < u.h) problems.push(`the steps (${Math.round(u.w)} x ${Math.round(u.h)}) do not fit a 9:5 cut of the page`);
  w = even(w); h = even(w / RATIO);
  const cx = u.x + u.w / 2; const cy = u.y + u.h / 2;
  const x = even(Math.max(0, Math.min(cx - w / 2, view.width - w)));
  const y = even(Math.max(0, Math.min(cy - h / 2, view.height - h)));
  return { crop: { x, y, w, h }, problems };
}

export interface SeenText { text: string; size: number; rect: Rect }

/** A step's words that would be under 11 px in the finished clip. */
export function textProblems(texts: SeenText[], crop: Rect): string[] {
  const k = CLIP.width / crop.w;
  const within = (r: Rect) => r.x >= crop.x && r.y >= crop.y && r.x + r.w <= crop.x + crop.w && r.y + r.h <= crop.y + crop.h;
  const small = texts.filter((t) => within(t.rect) && t.size * k < CLIP.minTextPx);
  const seen = new Set<string>();
  return small.filter((t) => !seen.has(t.text) && seen.add(t.text)).map((t) => `«${t.text}» is ${(t.size * k).toFixed(1)} px in the clip (${t.size} px on the page), under ${CLIP.minTextPx}: a smaller cut`);
}

export function sizeProblems(clips: Array<{ id: string; bytes: number; duration: number }>): string[] {
  const out: string[] = [];
  for (const c of clips) {
    if (c.bytes > CLIP.maxBytes) out.push(`${c.id}: ${Math.round(c.bytes / 1000)} KB, over ${CLIP.maxBytes / 1000} KB`);
    if (c.duration < CLIP.minS) out.push(`${c.id}: ${c.duration.toFixed(1)} s, under ${CLIP.minS} s`);
    if (c.duration > CLIP.maxS) out.push(`${c.id}: ${c.duration.toFixed(1)} s, over ${CLIP.maxS} s`);
  }
  const total = clips.reduce((s, c) => s + c.bytes, 0);
  if (total > CLIP.totalBytes) out.push(`all the clips: ${(total / 1e6).toFixed(1)} MB, over ${CLIP.totalBytes / 1e6} MB`);
  return out;
}

const r1 = (v: number) => Math.round(v * 10) / 10;

/** From a moment before the first step to the recording's end, less most of its clear last second. */
export function clipWindow(caps: Array<{ start: number }>, end: number): { t0: number; t1: number } {
  return { t0: r1(Math.max(0, caps[0].start - CLIP.leadS)), t1: r1(end - CLIP.tailCutS) };
}

/** Each step's line and when it starts, from the clip's start. */
export function stepsOf(caps: Array<{ i: number; start: number }>, capKeys: string[], t0: number): Array<{ capKey: string; at: number }> {
  return caps.map((c) => ({ capKey: capKeys[c.i], at: r1(c.start - t0) }));
}

/** «orders.1a2b3c4d»: a new recording is a new name, so no browser keeps an old one. */
export function hashedName(id: string, bytes: Buffer): string {
  return `${id}.${createHash('sha256').update(bytes).digest('hex').slice(0, 8)}`;
}
