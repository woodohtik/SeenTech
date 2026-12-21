/**
 * Joins a recording with its layers into the finished video, the v2 way (seen-customer-videos-fix-task.md, ف1,
 * from docs/tasks/reference/seen-customer-videos/v2/compose.py), with ffmpeg alone:
 *  1. the screen: the recorded frames at a steady 30 fps, at their own size (no zoom, no crop), with the
 *     spotlights, the rings of the presses and the pointer drawn over them from the timeline;
 *  2. the scene: 16:9, the screen over the whole width and the band under it; 9:16, the rounded window on
 *     its background with the caption under it; the captions fading in and out with their steps;
 *  3. the two cards, held; then all three joined with `concat -c copy`.
 * Each part is written as *.tmp.mp4 and renamed once ffmpeg has finished. Also: the checks of a file.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { BG, LAYOUT, type Kind } from './overlays';
import type { Timeline } from './record';
import { SPRITE, drawSpots, drawSprites } from './sprites';
import { SPOT_FADE_S, cursorExpr, durationLimits } from './timing';

const ENC = ['-c:v', 'libx264', '-crf', '19', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-r', '30', '-movflags', '+faststart'];
/** The screen before the scene: nearly lossless, as it is encoded again. */
const ENC_SCREEN = ['-c:v', 'libx264', '-crf', '12', '-preset', 'fast', '-pix_fmt', 'yuv420p', '-r', '30'];
export const INTRO_S = 2.6;
export const OUTRO_S = 3.2;
const TAIL_S = 0.8;
const BG_HEX = BG.replace('#', '0x');

export function run(bin: 'ffmpeg' | 'ffprobe', args: string[]): string {
  const r = spawnSync(bin, bin === 'ffmpeg' ? ['-y', '-loglevel', 'error', ...args] : args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.error) throw new Error(`${bin} could not start: ${r.error.message}`);
  if (r.status !== 0) throw new Error(`${bin} failed: ${(r.stderr || '').trim().split('\n').slice(-4).join(' | ')}`);
  return r.stdout;
}
const fwd = (p: string) => path.resolve(p).replace(/\\/g, '/');
const n3 = (v: number) => Number(v.toFixed(3)).toString();
/** ffmpeg into name.tmp.mp4, then renamed: a half-written file never has the final name. */
function encode(args: string[], file: string): string {
  const tmp = `${file}.tmp.mp4`;
  run('ffmpeg', [...args, tmp]);
  fs.renameSync(tmp, file);
  return file;
}
/** A long graph goes in a file: Windows cuts a command line at 32 767 characters. */
function graph(work: string, name: string, parts: string[]): string[] {
  const file = path.join(work, `${name}.txt`);
  fs.writeFileSync(file, parts.join(';\n'));
  return ['-filter_complex_script', file];
}

/** 1. The recorded frames at 30 fps, with the spotlights, the rings and the pointer drawn on them. */
async function drawScreen(tl: Timeline, work: string): Promise<{ file: string; dur: number }> {
  const fr = tl.frames; const dsf = tl.view.dsf;
  const W = Math.round(tl.view.width * dsf); const H = Math.round(tl.view.height * dsf);
  const sprites = path.join(work, 'sprites');
  await drawSprites(tl.mode, tl.view, sprites);
  const spotFiles = await drawSpots(tl.spots, tl.view, path.join(work, 'spots'));

  const list = path.join(work, 'frames.txt');
  const lines = ['ffconcat version 1.0'];
  fr.forEach((x, i) => { const d = i + 1 < fr.length ? fr[i + 1].t - x.t : TAIL_S; lines.push(`file '${fwd(x.f)}'`, `duration ${Math.max(d, 0.001).toFixed(4)}`); });
  lines.push(`file '${fwd(fr[fr.length - 1].f)}'`);
  fs.writeFileSync(list, lines.join('\n') + '\n');
  const dur = fr[fr.length - 1].t + TAIL_S;

  const ins = ['-f', 'concat', '-safe', '0', '-i', list, '-loop', '1', '-t', n3(dur), '-i', path.join(sprites, 'pointer.png')];
  const fc = [`[0]fps=30,scale=${W}:${H}:flags=lanczos,setsar=1[b0]`];
  let last = 'b0'; let k = 0; let input = 2;
  tl.spots.forEach((s, j) => {
    const d = Math.max(s.end - s.start, 0.1); const fade = Math.min(SPOT_FADE_S, d / 2);
    ins.push('-loop', '1', '-t', n3(d), '-i', spotFiles[j]);
    fc.push(`[${input++}]format=rgba,fade=t=in:st=0:d=${n3(fade)}:alpha=1,fade=t=out:st=${n3(d - fade)}:d=${n3(fade)}:alpha=1,setpts=PTS-STARTPTS+${n3(s.start)}/TB[s${j}]`);
    fc.push(`[${last}][s${j}]overlay=0:0:eof_action=pass[b${++k}]`); last = `b${k}`;
  });
  const half = (SPRITE.ring.w * dsf) / 2;
  tl.clicks.forEach((c, j) => {
    ins.push('-framerate', '30', '-start_number', '0', '-i', path.join(sprites, 'ring-%02d.png'));
    fc.push(`[${input++}]format=rgba,setpts=PTS-STARTPTS+${n3(c.t)}/TB[r${j}]`);
    fc.push(`[${last}][r${j}]overlay=${n3(c.x * dsf - half)}:${n3(c.y * dsf - half)}:eof_action=pass[b${++k}]`); last = `b${k}`;
  });
  const tip = tl.mode === 'desktop' ? SPRITE.arrow : SPRITE.touch;
  const x = cursorExpr(tl.moves, 'x', tl.cursor0.x, dsf, tip.tipX * dsf);
  const y = cursorExpr(tl.moves, 'y', tl.cursor0.y, dsf, tip.tipY * dsf);
  fc.push(`[1]format=rgba[ptr]`, `[${last}][ptr]overlay=x='${x}':y='${y}':eval=frame,format=yuv420p[vo]`);
  const file = encode([...ins, ...graph(work, 'screen', fc), '-map', '[vo]', '-t', n3(dur), ...ENC_SCREEN], path.join(work, 'screen.mp4'));
  return { file, dur };
}

export async function composeVideo(recDir: string, ovDir: string, kind: Kind, out: string): Promise<string> {
  const L = LAYOUT[kind];
  const work = path.join(path.dirname(out), `work-${path.basename(out, '.mp4')}`);
  fs.rmSync(work, { recursive: true, force: true });
  fs.mkdirSync(work, { recursive: true });
  const tl = JSON.parse(fs.readFileSync(path.join(recDir, 'timeline.json'), 'utf8')) as Timeline;
  if (!tl.frames.length) throw new Error(`no frames in ${recDir}`);
  const { file: screen, dur } = await drawScreen(tl, work);

  // 2. The scene, and the captions fading in and out with their steps.
  const ov = (f: string) => path.join(ovDir, `${kind}-${f}.png`);
  const loop = (f: string, d = dur) => ['-loop', '1', '-t', n3(d), '-i', f];
  const ins: string[] = []; const fc: string[] = [];
  if (kind === 'wide') {
    ins.push('-i', screen, ...loop(ov('bar')));
    fc.push(`[0]pad=${L.W}:${L.H}:0:0:color=${BG_HEX}[p]`, `[p][1]overlay=0:${L.cap.y}[v0]`);
  } else {
    ins.push(...loop(ov('bg')), '-i', screen, ...loop(ov('mask')));
    fc.push(`[1]scale=${L.win.w}:${L.win.h}:flags=lanczos,format=rgba[s]`, '[2]format=gray[m]', '[s][m]alphamerge[sm]', `[0][sm]overlay=${L.win.x}:${L.win.y}[v0]`);
  }
  const first = ins.filter((a) => a === '-i').length;
  let last = 'v0';
  tl.caps.forEach((c, k) => {
    const st = c.start; const d = Math.max(Math.min(c.end, dur) - st, 0.4);
    ins.push(...loop(ov(`cap${c.i}`), d));
    fc.push(`[${first + k}]format=rgba,fade=t=in:st=0:d=0.3:alpha=1,fade=t=out:st=${n3(Math.max(d - 0.3, 0))}:d=0.3:alpha=1,setpts=PTS-STARTPTS+${n3(st)}/TB[c${k}]`);
    fc.push(`[${last}][c${k}]overlay=0:${L.cap.y}:eof_action=pass[v${k + 1}]`); last = `v${k + 1}`;
  });
  fc.push(`[${last}]fade=t=in:st=0:d=0.4:color=${BG_HEX},fade=t=out:st=${n3(dur - 0.4)}:d=0.4:color=${BG_HEX},format=yuv420p[vo]`);
  const main = encode([...ins, ...graph(work, 'scene', fc), '-map', '[vo]', '-t', n3(dur), ...ENC], path.join(work, 'main.mp4'));

  // 3. The cards, held, and the three joined without encoding again.
  const still = (png: string, secs: number, name: string, fin: number, fout: number) =>
    encode(['-framerate', '30', '-loop', '1', '-t', String(secs), '-i', png, '-vf',
      `format=yuv420p,fade=t=in:st=0:d=${fin}:color=${BG_HEX},fade=t=out:st=${(secs - fout).toFixed(2)}:d=${fout}:color=${BG_HEX}`, '-t', String(secs), ...ENC], path.join(work, name));
  const intro = still(ov('intro'), INTRO_S, 'intro.mp4', 0.3, 0.4);
  const outro = still(ov('outro'), OUTRO_S, 'outro.mp4', 0.4, 0.5);
  const all = path.join(work, 'all.txt');
  fs.writeFileSync(all, [intro, main, outro].map((p) => `file '${fwd(p)}'`).join('\n') + '\n');
  encode(['-f', 'concat', '-safe', '0', '-i', all, '-c', 'copy', '-movflags', '+faststart'], out);
  fs.rmSync(work, { recursive: true, force: true });
  return out;
}

export interface Probe { width: number; height: number; fps: number; pixFmt: string; codec: string; duration: number; bytes: number; faststart: boolean }

/** The moov box comes before mdat: the file starts playing before it has all come. */
export function isFastStart(file: string): boolean {
  const fd = fs.openSync(file, 'r');
  try {
    const head = Buffer.alloc(8); let at = 0; const size = fs.fstatSync(fd).size;
    while (at + 8 <= size) {
      fs.readSync(fd, head, 0, 8, at);
      const len = head.readUInt32BE(0); const type = head.toString('latin1', 4, 8);
      if (type === 'moov') return true;
      if (type === 'mdat') return false;
      let box = len;
      if (len === 1) { const big = Buffer.alloc(8); fs.readSync(fd, big, 0, 8, at + 8); box = Number(big.readBigUInt64BE(0)); }
      if (box < 8) return false;
      at += box;
    }
    return false;
  } finally { fs.closeSync(fd); }
}

export function probeVideo(file: string): Probe {
  const j = JSON.parse(run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,r_frame_rate,pix_fmt,codec_name:format=duration', '-of', 'json', file]));
  const s = j.streams[0]; const [a, b] = String(s.r_frame_rate).split('/').map(Number);
  return { width: s.width, height: s.height, fps: a / (b || 1), pixFmt: s.pix_fmt, codec: s.codec_name, duration: Number(j.format.duration), bytes: fs.statSync(file).size, faststart: isFastStart(file) };
}

/** The checks of one file: what is wrong with it, or nothing. */
export function videoProblems(p: Probe, kind: Kind, no: number): string[] {
  const want = kind === 'wide' ? [1920, 1080] : [1080, 1920];
  const [min, max] = durationLimits(no);
  const out: string[] = [];
  if (p.width !== want[0] || p.height !== want[1]) out.push(`${p.width}x${p.height}, not ${want[0]}x${want[1]}`);
  if (Math.abs(p.fps - 30) > 0.01) out.push(`${p.fps} fps, not 30`);
  if (p.pixFmt !== 'yuv420p') out.push(`${p.pixFmt}, not yuv420p`);
  if (p.codec !== 'h264') out.push(`${p.codec}, not h264`);
  if (!p.faststart) out.push('not faststart');
  if (p.bytes >= 16 * 1024 * 1024) out.push(`${(p.bytes / 1e6).toFixed(1)} MB, not under 16 MB (WhatsApp)`);
  if (p.duration < min || p.duration > max) out.push(`${p.duration.toFixed(1)} s, not ${min} to ${max}`);
  return out;
}
