/**
 * A help clip from its recording (seen-help-clips-real-task.md §1, from docs/tasks/reference/seen-help-clips-real/make.py):
 * the recorded frames cut at one fixed place (no zoom, no camera), made 720 x 400, with the steps' spotlights,
 * the rings of the presses and the pointer drawn over them from the timeline, at 15 frames a second; then
 * H.264, yuv420p, +faststart, no sound. The picture of each moment comes from frameAt(), which the poster and
 * the review sheet use too, so what they show is what the clip shows.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import sharp from 'sharp';
import type { Timeline } from '../record';
import { SPOT_FADE_S, SPOT_RADIUS, easeInOut, type Rect } from '../timing';
import { CLIP } from './plan';

const BG = '#f3f5f7';
const FADE_S = 0.3;
const RING_S = 0.5;
const ARROW = 'M1 1l13 9-6 1 3.5 7-2.6 1.2L5.5 12 1 16z';
const ease = (u: number) => 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, u)));

/** Where the pointer is at time t (CSS px), as the recorder moved it. */
export function pointerAt(tl: Pick<Timeline, 'cursor0' | 'moves'>, t: number): { x: number; y: number } {
  let x = tl.cursor0.x; let y = tl.cursor0.y;
  for (const m of tl.moves) {
    if (t >= m.t1) { x = m.x1; y = m.y1; continue; }
    if (t >= m.t0) { const k = easeInOut((t - m.t0) / Math.max(m.t1 - m.t0, 0.001)); return { x: m.x0 + (m.x1 - m.x0) * k, y: m.y0 + (m.y1 - m.y0) * k }; }
    break;
  }
  return { x, y };
}

export class ClipFrames {
  private cache = new Map<number, Buffer>();
  private readonly S: number;
  constructor(private tl: Timeline, private crop: Rect, private win: { t0: number; t1: number }) {
    this.S = CLIP.width / crop.w;
  }

  /** The recorded frame on screen at t, cut and made 720 x 400 (raw RGB). */
  private async page(t: number): Promise<Buffer> {
    const fr = this.tl.frames;
    let i = 0;
    for (let k = 0; k < fr.length && fr[k].t <= t; k++) i = k;
    const hit = this.cache.get(i);
    if (hit) return hit;
    const d = this.tl.view.dsf; const c = this.crop;
    const buf = await sharp(fr[i].f)
      .extract({ left: Math.round(c.x * d), top: Math.round(c.y * d), width: Math.round(c.w * d), height: Math.round(c.h * d) })
      .resize(CLIP.width, CLIP.height, { kernel: 'lanczos3' })
      .removeAlpha().raw().toBuffer();
    this.cache.clear(); // frames come in order: one kept is enough
    this.cache.set(i, buf);
    return buf;
  }

  private overlay(t: number, fade: boolean): string {
    const { S, crop: c } = this; const W = CLIP.width; const H = CLIP.height;
    const X = (x: number) => (x - c.x) * S; const Y = (y: number) => (y - c.y) * S;
    const parts: string[] = [];
    for (const s of this.tl.spots) {
      const a = t >= s.start ? Math.min(ease((t - s.start) / SPOT_FADE_S), 1 - ease((t - s.end) / SPOT_FADE_S)) : 0;
      if (a <= 0.01) continue;
      const r = s.rect; const x0 = X(r.x); const y0 = Y(r.y); const w = r.w * S; const h = r.h * S; const rad = SPOT_RADIUS * S;
      const hole = `M${x0 + rad},${y0}h${w - 2 * rad}a${rad},${rad} 0 0 1 ${rad},${rad}v${h - 2 * rad}a${rad},${rad} 0 0 1 -${rad},${rad}h-${w - 2 * rad}a${rad},${rad} 0 0 1 -${rad},-${rad}v-${h - 2 * rad}a${rad},${rad} 0 0 1 ${rad},-${rad}z`;
      parts.push(`<path fill-rule="evenodd" fill="rgb(8,30,45)" fill-opacity="${(0.34 * a).toFixed(3)}" d="M0,0H${W}V${H}H0z ${hole}"/>`);
      parts.push(`<rect x="${x0}" y="${y0}" width="${w}" height="${h}" rx="${rad}" fill="none" stroke="#38bdf8" stroke-opacity="${a.toFixed(3)}" stroke-width="3"/>`);
    }
    for (const k of this.tl.clicks) {
      const u = (t - k.t) / RING_S;
      if (u < 0 || u > 1) continue;
      parts.push(`<circle cx="${X(k.x)}" cy="${Y(k.y)}" r="${(6 + 22 * u) * S}" fill="none" stroke="rgb(15,110,150)" stroke-opacity="${(0.9 * (1 - u)).toFixed(3)}" stroke-width="3"/>`);
    }
    const p = pointerAt(this.tl, t); const k = 1.375 * Math.max(S, 0.8);
    parts.push(`<path d="${ARROW}" transform="translate(${X(p.x) - k},${Y(p.y) - k}) scale(${k})" fill="#0e2a42" stroke="#fff" stroke-width="${(1.3 / k * 1.2).toFixed(3)}" stroke-linejoin="round"/>`);
    if (fade) {
      const f = Math.min(1, (t - this.win.t0) / FADE_S, (this.win.t1 - t) / FADE_S);
      if (f < 1) parts.push(`<rect width="${W}" height="${H}" fill="${BG}" fill-opacity="${(1 - Math.max(0, f)).toFixed(3)}"/>`);
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${parts.join('')}</svg>`;
  }

  /** The clip's picture at time t of the recording (raw RGB 720 x 400). */
  async at(t: number, fade = true): Promise<Buffer> {
    const base = await this.page(t);
    return sharp(base, { raw: { width: CLIP.width, height: CLIP.height, channels: 3 } })
      .composite([{ input: Buffer.from(this.overlay(t, fade)) }])
      .removeAlpha().raw().toBuffer();
  }

  async jpeg(t: number, file: string, quality = 82): Promise<void> {
    await sharp(await this.at(t, false), { raw: { width: CLIP.width, height: CLIP.height, channels: 3 } }).jpeg({ quality, mozjpeg: true }).toFile(file);
  }
}

/** The clip itself: every frame from t0 to t1, into ffmpeg. */
export async function encodeClip(frames: ClipFrames, win: { t0: number; t1: number }, out: string): Promise<void> {
  const tmp = `${out}.tmp.mp4`;
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${CLIP.width}x${CLIP.height}`, '-r', String(CLIP.fps), '-i', '-',
    '-c:v', 'libx264', '-crf', String(CLIP.crf), '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', tmp], { stdio: ['pipe', 'ignore', 'pipe'] });
  let err = '';
  ff.stderr.on('data', (d) => { err += String(d); });
  const done = new Promise<void>((resolve, reject) => ff.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg: ${err.trim().split('\n').slice(-3).join(' | ')}`)))));
  const n = Math.round((win.t1 - win.t0) * CLIP.fps);
  for (let k = 0; k < n; k++) {
    const buf = await frames.at(win.t0 + k / CLIP.fps);
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
  }
  ff.stdin.end();
  await done;
  fs.renameSync(tmp, out);
}
