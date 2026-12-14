/**
 * The help clips from the real screens (seen-help-clips-real-task.md §1):
 *   npm run clips                 the four
 *   npm run clips -- new_order    one (or several: orders cash)
 *   npm run clips -- --no-build   reuse the app built by an earlier run (of this or of `npm run videos`)
 *
 * Each clip is a short story (clips/scenarios/) recorded the customer videos' way (record.ts) in their made-up
 * shop on the LOCAL database, in inches; then cut at one fixed place that holds its steps (clips/plan.ts), with
 * the pointer and the spotlights drawn on (clips/render.ts). Out, into public/help-clips/ (in git: they are the
 * site's own pictures, of a made-up shop): <id>.<hash8>.mp4, its poster <id>.<hash8>.jpg, and manifest.json
 * with each clip's steps and times (the words stay text, from i18n), when it was recorded and from which commit,
 * and the files it shows. A review sheet of each in videos/out/help-clips/ (not in git). Nothing is uploaded.
 * A clip over its limits, a step's words too small in the cut, or a step off its element fails the run, and its
 * old files stay.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { Locator } from '@playwright/test';
import ar from '../../src/i18n/locales/ar.json';
import { probeVideo } from './compose';
import { SEEN_URL, buildApp, localSupabase, need, startApp } from './localApp';
import { recordVideo } from './record';
import type { Scenario } from './types';
import { seedVideoShop } from './seed';
import { stepProblems } from './timing';
import { CLIP_DEFINITIONS, clipDefinition, type ClipDefinition } from './clips/definitions';
import { CLIP, clipWindow, cropFor, hashedName, sizeProblems, stepsOf, textProblems, type SeenText } from './clips/plan';
import { ClipFrames, encodeClip } from './clips/render';
import { clipSheet } from './clips/sheet';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..', '..');
export const CLIPS_DIR = path.join(ROOT, 'public', 'help-clips');
export const MANIFEST = path.join(CLIPS_DIR, 'manifest.json');
const WORK = path.join(ROOT, 'videos', 'work', 'help-clips');
const SHEETS = path.join(ROOT, 'videos', 'out', 'help-clips');

export interface ManifestClip {
  file: string; poster: string; duration: number;
  steps: Array<{ capKey: string; at: number }>;
  recordedAt: string; appCommit: string; watch: string[];
}
export interface Manifest { version: 1; clips: Record<string, ManifestClip> }

const lookup = (key: string): string => {
  const v = key.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), ar);
  if (typeof v !== 'string') throw new Error(`${key} is not in ar.json`);
  return v;
};

export function readManifest(): Manifest {
  return fs.existsSync(MANIFEST) ? (JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) as Manifest) : { version: 1, clips: {} };
}

/**
 * The words a step's element shows, with their size and place (CSS px): the cut must keep them readable.
 * No named function inside (tsx would wrap it in a helper the page does not have).
 */
const wordsOf = (loc: Locator): Promise<SeenText[]> => loc.evaluate((root) => {
  const out: Array<{ text: string; size: number; rect: { x: number; y: number; w: number; h: number } }> = [];
  for (const el of [root, ...Array.from(root.querySelectorAll('*'))]) {
    const field = el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement;
    const text = (field ? ((el as HTMLInputElement).value || (el as HTMLInputElement).placeholder)
      : Array.from(el.childNodes).filter((n) => n.nodeType === 3).map((n) => n.textContent ?? '').join('')).trim();
    const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
    if (!text || r.width <= 0 || r.height <= 0 || cs.visibility === 'hidden' || cs.opacity === '0') continue;
    out.push({ text: text.slice(0, 40), size: parseFloat(cs.fontSize), rect: { x: r.x, y: r.y, w: r.width, h: r.height } });
  }
  return out;
});

async function makeClip(def: ClipDefinition, commit: string): Promise<{ entry?: ManifestClip; problems: string[] }> {
  const work = path.join(WORK, def.id);
  const rec = path.join(work, 'rec');
  fs.mkdirSync(work, { recursive: true });
  const caps = def.capKeys.map(lookup);
  const sc: Scenario = { no: def.shop, of: 0, slug: `clip-${def.id}`, title: def.id, next: '', who: 'owner', start: def.start, caps, run: def.run };
  const demo = await seedVideoShop(def.shop);
  const texts: SeenText[] = [];
  const tl = await recordVideo(sc, 'desktop', rec, { baseUrl: SEEN_URL, demo, log: console.log, onCap: async (_i, loc) => { texts.push(...(await wordsOf(loc))); } });
  const problems = [...tl.errors, ...stepProblems(tl)];
  const shown = tl.caps.map((c) => c.i);
  if (JSON.stringify(shown) !== JSON.stringify(def.capKeys.map((_, i) => i))) problems.push(`steps shown ${shown.join(',')}, expected 0..${def.capKeys.length - 1}`);

  const win = clipWindow(tl.caps, tl.duration);
  // What was lit before the first step (the press that opened the page) is not the clip's, nor drawn in it.
  const clipTl = { ...tl, spots: tl.spots.filter((s) => s.end > tl.caps[0].start && s.start < win.t1) };
  const lit = clipTl.spots.map((s) => s.rect);
  const { crop, problems: cut } = cropFor(lit, def.pad, tl.view);
  problems.push(...cut, ...textProblems(texts, crop));
  const steps = stepsOf(tl.caps, def.capKeys, win.t0);
  const duration = Math.round((win.t1 - win.t0) * 10) / 10;

  const frames = new ClipFrames(clipTl, crop, win);
  const tmp = path.join(work, `${def.id}.mp4`);
  await encodeClip(frames, win, tmp);
  const probe = probeVideo(tmp);
  const bytes = fs.statSync(tmp).size;
  problems.push(...sizeProblems([{ id: def.id, bytes, duration: probe.duration }]));
  if (probe.width !== CLIP.width || probe.height !== CLIP.height) problems.push(`${probe.width}x${probe.height}, not ${CLIP.width}x${CLIP.height}`);
  if (probe.codec !== 'h264' || probe.pixFmt !== 'yuv420p' || !probe.faststart) problems.push(`${probe.codec} ${probe.pixFmt}${probe.faststart ? '' : ', not +faststart'}: not what every browser plays at once`);

  fs.mkdirSync(SHEETS, { recursive: true });
  const sheetSteps = tl.caps.map((c, k) => ({ text: caps[c.i], at: steps[k].at, t: (c.start + c.end) / 2 }));
  await clipSheet(frames, sheetSteps, `${def.id}: ${duration} s, ${Math.round(bytes / 1000)} KB, cut ${crop.w} x ${crop.h} at ${crop.x},${crop.y}`, path.join(SHEETS, `${def.id}-sheet.png`));
  console.log(`${problems.length ? 'FAIL' : 'ok  '} ${def.id}: ${duration} s, ${Math.round(bytes / 1000)} KB, cut ${crop.w}x${crop.h}${problems.length ? `\n     ${problems.join('\n     ')}` : ''}`);
  if (problems.length) return { problems };

  const name = hashedName(def.id, fs.readFileSync(tmp));
  for (const f of fs.readdirSync(CLIPS_DIR)) if (f.startsWith(`${def.id}.`) && /\.(mp4|jpg)$/.test(f)) fs.rmSync(path.join(CLIPS_DIR, f));
  fs.copyFileSync(tmp, path.join(CLIPS_DIR, `${name}.mp4`));
  // The poster: the first step lit, a moment after it comes.
  await frames.jpeg(Math.min(tl.caps[0].start + 0.6, win.t1), path.join(CLIPS_DIR, `${name}.jpg`), 78);
  return {
    problems,
    entry: { file: `${name}.mp4`, poster: `${name}.jpg`, duration, steps, recordedAt: new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' }), appCommit: commit, watch: def.watch },
  };
}

async function main() {
  const args = process.argv.slice(2);
  const noBuild = args.includes('--no-build');
  const ids = args.filter((a) => !a.startsWith('--'));
  const defs = ids.length ? ids.map(clipDefinition) : CLIP_DEFINITIONS;

  need('ffmpeg', ['-version']);
  need('docker', ['--version']);
  const local = localSupabase();
  Object.assign(process.env, { VIDEOS_SUPABASE_URL: local.url, VIDEOS_SERVICE_ROLE_KEY: local.service, VIDEOS_DB_CONTAINER: local.container });
  if (!noBuild) await buildApp(local);
  fs.mkdirSync(CLIPS_DIR, { recursive: true });
  const commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
  const app = await startApp(local);
  const manifest = readManifest();
  let failed = 0;
  try {
    for (const def of defs) {
      try {
        const { entry, problems } = await makeClip(def, commit);
        if (entry) manifest.clips[def.id] = entry;
        if (problems.length) failed++;
      } catch (e) {
        failed++;
        console.log(`FAIL ${def.id}: ${(e as Error).message}`);
      }
    }
  } finally {
    app.kill();
  }
  manifest.clips = Object.fromEntries(Object.entries(manifest.clips).sort(([a], [b]) => a.localeCompare(b)));
  fs.writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
  const all = Object.entries(manifest.clips).map(([id, c]) => ({ id, bytes: fs.statSync(path.join(CLIPS_DIR, c.file)).size, duration: c.duration }));
  const over = sizeProblems(all);
  for (const o of over) console.log(`FAIL ${o}`);
  console.log(`\n${defs.length - failed} of ${defs.length} clips made; ${all.length} in the manifest, ${(all.reduce((s, c) => s + c.bytes, 0) / 1e6).toFixed(2)} MB; sheets in videos/out/help-clips/`);
  if (failed || over.length) process.exit(1);
}

const invoked = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
if (invoked) main().catch((e) => { console.error((e as Error).message); process.exit(1); });
