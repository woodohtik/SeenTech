/**
 * Joins a recording with its still layers into the finished video (seen-customer-videos-task.md,
 * phase 1), as docs/tasks/reference/seen-customer-videos/compose.py does: one ffmpeg run per
 * part (the screen at a steady 30 fps; the scene with its captions; the two cards), then
 * `concat -c copy`. Each part is written as *.tmp.mp4 and renamed once ffmpeg has finished.
 * The desktop's zoom is already in the frames (record.ts), so nothing is resized here but
 * the frame to its window. Also: the checks of phase 4 and the review sheet.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { BG, LAYOUT, type Kind } from './overlays';
import type { Timeline } from './record';

const ENC = ['-c:v', 'libx264', '-crf', '19', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-r', '30', '-movflags', '+faststart'];
export const INTRO_S = 2.6;
export const OUTRO_S = 3.2;
const TAIL_S = 0.8;
const BG_HEX = BG.replace('#', '0x');

function run(bin: 'ffmpeg' | 'ffprobe', args: string[]): string {
  const r = spawnSync(bin, bin === 'ffmpeg' ? ['-y', '-loglevel', 'error', ...args] : args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.error) throw new Error(`${bin} could not start: ${r.error.message}`);
  if (r.status !== 0) throw new Error(`${bin} failed: ${(r.stderr || '').trim().split('\n').slice(-4).join(' | ')}`);
  return r.stdout;
}
const fwd = (p: string) => path.resolve(p).replace(/\\/g, '/');
/** ffmpeg into name.tmp.mp4, then renamed: a half-written file never has the final name. */
function encode(args: string[], file: string): string {
  const tmp = `${file}.tmp.mp4`;
  run('ffmpeg', [...args, tmp]);
  fs.renameSync(tmp, file);
  return file;
}

export function composeVideo(recDir: string, ovDir: string, kind: Kind, out: string): string {
  const L = LAYOUT[kind];
  const work = path.join(path.dirname(out), `work-${path.basename(out, '.mp4')}`);
  fs.rmSync(work, { recursive: true, force: true });
  fs.mkdirSync(work, { recursive: true });
  const tl = JSON.parse(fs.readFileSync(path.join(recDir, 'timeline.json'), 'utf8')) as Timeline;
  const fr = tl.frames; const caps = tl.caps;
  if (!fr.length) throw new Error(`no frames in ${recDir}`);

  // 1. The screen at a steady 30 fps from the timed frames.
  const list = path.join(work, 'frames.txt');
  const lines = ['ffconcat version 1.0'];
  fr.forEach((x, i) => { const d = i + 1 < fr.length ? fr[i + 1].t - x.t : TAIL_S; lines.push(`file '${fwd(x.f)}'`, `duration ${Math.max(d, 0.001).toFixed(4)}`); });
  lines.push(`file '${fwd(fr[fr.length - 1].f)}'`);
  fs.writeFileSync(list, lines.join('\n') + '\n');
  const dur = fr[fr.length - 1].t + TAIL_S;
  const screen = encode(['-f', 'concat', '-safe', '0', '-i', list, '-vf', `fps=30,scale=${L.win.w}:${L.win.h}:flags=lanczos,format=yuv420p`, '-t', dur.toFixed(3), ...ENC], path.join(work, 'screen.mp4'));

  // 2. The scene: the background, the rounded screen, the captions fading in and out.
  const ov = (f: string) => path.join(ovDir, `${kind}-${f}.png`);
  const ins = ['-loop', '1', '-t', dur.toFixed(3), '-i', ov('bg'), '-i', screen, '-loop', '1', '-t', dur.toFixed(3), '-i', ov('mask')];
  const fc = ['[1]format=rgba[s]', '[2]format=gray[m]', '[s][m]alphamerge[sm]', `[0][sm]overlay=${L.win.x}:${L.win.y}[v0]`];
  let last = 'v0';
  caps.forEach((c, k) => {
    const st = c.start; const en = Math.min(c.end, dur); const d = Math.max(en - st, 0.4);
    ins.push('-loop', '1', '-t', d.toFixed(3), '-i', ov(`cap${c.i}`));
    fc.push(`[${3 + k}]format=rgba,fade=t=in:st=0:d=0.3:alpha=1,fade=t=out:st=${Math.max(d - 0.3, 0).toFixed(3)}:d=0.3:alpha=1,setpts=PTS-STARTPTS+${st.toFixed(3)}/TB[c${k}]`);
    fc.push(`[${last}][c${k}]overlay=0:${L.cap.y}:eof_action=pass[v${k + 1}]`); last = `v${k + 1}`;
  });
  fc.push(`[${last}]fade=t=in:st=0:d=0.4:color=${BG_HEX},fade=t=out:st=${(dur - 0.4).toFixed(3)}:d=0.4:color=${BG_HEX},format=yuv420p[vo]`);
  const main = encode([...ins, '-filter_complex', fc.join(';'), '-map', '[vo]', '-t', dur.toFixed(3), ...ENC], path.join(work, 'main.mp4'));

  // 3. The cards, held.
  const still = (png: string, secs: number, name: string, fin: number, fout: number) =>
    encode(['-framerate', '30', '-loop', '1', '-t', String(secs), '-i', png, '-vf',
      `format=yuv420p,fade=t=in:st=0:d=${fin}:color=${BG_HEX},fade=t=out:st=${(secs - fout).toFixed(2)}:d=${fout}:color=${BG_HEX}`, '-t', String(secs), ...ENC], path.join(work, name));
  const intro = still(ov('intro'), INTRO_S, 'intro.mp4', 0.3, 0.4);
  const outro = still(ov('outro'), OUTRO_S, 'outro.mp4', 0.4, 0.5);

  // 4. Joined without encoding again.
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

/** Phase 4's checks of one file: what is wrong with it, or nothing. */
export function videoProblems(p: Probe, kind: Kind): string[] {
  const want = kind === 'wide' ? [1920, 1080] : [1080, 1920];
  const out: string[] = [];
  if (p.width !== want[0] || p.height !== want[1]) out.push(`${p.width}x${p.height}, not ${want[0]}x${want[1]}`);
  if (Math.abs(p.fps - 30) > 0.01) out.push(`${p.fps} fps, not 30`);
  if (p.pixFmt !== 'yuv420p') out.push(`${p.pixFmt}, not yuv420p`);
  if (p.codec !== 'h264') out.push(`${p.codec}, not h264`);
  if (!p.faststart) out.push('not faststart');
  if (p.bytes >= 16 * 1024 * 1024) out.push(`${(p.bytes / 1e6).toFixed(1)} MB, not under 16 MB (WhatsApp)`);
  if (p.duration < 36 || p.duration > 51) out.push(`${p.duration.toFixed(1)} s, not 36 to 51`);
  return out;
}

/** Six moments of the video on one sheet, for the review. */
export function reviewSheet(video: string, kind: Kind, out: string): string {
  const d = probeVideo(video).duration;
  const at = [0.06, 0.2, 0.36, 0.52, 0.7, 0.9].map((k) => Math.round(k * d * 30));
  const select = at.map((n) => `eq(n\\,${n})`).join('+');
  const tile = kind === 'wide' ? 'scale=640:360,tile=3x2:padding=8:color=white' : 'scale=360:640,tile=3x2:padding=8:color=white';
  run('ffmpeg', ['-i', video, '-vf', `select='${select}',${tile}`, '-vsync', '0', '-frames:v', '1', out]);
  return out;
}
