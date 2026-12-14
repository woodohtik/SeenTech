/**
 * The customer videos, end to end (seen-customer-videos-task.md):
 *   npm run videos              the eight, 16:9 (the founder's decision of 14 December: the phone size waits)
 *   npm run videos -- 05        video 5, 16:9
 *   npm run videos -- --tall    9:16 too (the tools keep it; it is built only when asked)
 *   npm run videos -- 05 tall   video 5, one size only (tall | wide)
 *   npm run videos -- --no-build   reuse the app built by an earlier run
 *
 * On the LOCAL database only (`npx supabase start -x studio,imgproxy`, as the golden paths'
 * CI job): it refuses any Supabase address but localhost / 127.0.0.1. The app is built and
 * served from node_modules/.cache/seen-videos-app (out of tsc's and eslint's way) with no
 * env file at all (never .env.local): only the local
 * address and keys below reach it. Each recording starts from a fresh shop (seed.ts).
 * Out: videos/out/seen-0N-<slug>-16x9.mp4 (and -9x16.mp4), each with its -cover.jpg (the start card) and
 * -sheet.png (each step at its middle, with its words), and videos/out/report.json. A step whose element
 * is not on the screen, or whose spotlight is not, is a problem there, and the run fails (seen-customer-
 * videos-fix-task.md, ف5). Nothing is uploaded or sent.
 */
import fs from 'node:fs';
import path from 'node:path';
import { composeVideo, probeVideo, videoProblems, type Probe } from './compose';
import { SEEN_URL, buildApp, localSupabase, need, startApp } from './localApp';
import { drawOverlays, type Kind } from './overlays';
import { recordVideo, type Mode } from './record';
import { SCENARIOS, scenarioByNo, videoName, type Scenario } from './scenarios';
import { seedVideoShop } from './seed';
import { reviewSheet } from './sheet';
import { stepProblems } from './timing';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..', '..');
const OUT = path.join(ROOT, 'videos', 'out');
const WORK = path.join(ROOT, 'videos', 'work');
const SIZES: Array<{ kind: Kind; mode: Mode; tag: string }> = [
  { kind: 'tall', mode: 'mobile', tag: '9x16' },
  { kind: 'wide', mode: 'desktop', tag: '16x9' },
];

interface Result { video: string; size: string; file?: string; probe?: Probe; problems: string[] }

async function makeVideo(sc: Scenario, kinds: Kind[]): Promise<Result[]> {
  const name = videoName(sc);
  const ov = path.join(WORK, name, 'overlays');
  const { overflow } = await drawOverlays(sc, ov);
  const results: Result[] = [];
  for (const size of SIZES.filter((s) => kinds.includes(s.kind))) {
    const label = `${name}-${size.tag}`;
    const problems = overflow.filter((o) => o.startsWith(size.kind)).map((o) => `caption does not fit: ${o}`);
    try {
      const demo = await seedVideoShop(sc.no);
      const rec = path.join(WORK, name, `rec-${size.mode}`);
      const tl = await recordVideo(sc, size.mode, rec, { baseUrl: SEEN_URL, demo, log: console.log });
      problems.push(...tl.errors, ...stepProblems(tl));
      if (tl.blocked.length) console.log(`  ${label}: requests refused (outside this machine): ${tl.blocked.join(', ')}`);
      const shown = tl.caps.map((c) => c.i);
      const want = sc.caps.map((_, i) => i).filter((i) => shown.includes(i) || !(sc.optionalCaps ?? []).includes(i));
      if (JSON.stringify(shown) !== JSON.stringify(want)) problems.push(`captions shown ${shown.join(',')}, expected ${want.join(',')}`);
      if (shown.length < 4) problems.push(`only ${shown.length} steps`);
      const file = path.join(OUT, `${label}.mp4`);
      await composeVideo(rec, ov, size.kind, file);
      const probe = probeVideo(file);
      problems.push(...videoProblems(probe, size.kind, sc.no));
      fs.copyFileSync(path.join(ov, `${size.kind}-cover.jpg`), path.join(OUT, `${label}-cover.jpg`));
      await reviewSheet(file, tl, size.kind, path.join(OUT, `${label}-sheet.png`), `${label}: ${sc.title}`);
      results.push({ video: name, size: size.tag, file: path.relative(ROOT, file), probe, problems });
    } catch (e) {
      results.push({ video: name, size: size.tag, problems: [...problems, (e as Error).message] });
    }
    const last = results[results.length - 1];
    console.log(`${last.problems.length ? 'FAIL' : 'ok  '} ${label}${last.probe ? ` ${last.probe.duration.toFixed(1)} s, ${(last.probe.bytes / 1e6).toFixed(1)} MB` : ''}${last.problems.length ? `\n     ${last.problems.join('\n     ')}` : ''}`);
  }
  return results;
}

async function main() {
  const args = process.argv.slice(2);
  const noBuild = args.includes('--no-build');
  const nos = args.filter((a) => /^\d+$/.test(a)).map(Number);
  const only = args.filter((a) => a === 'tall' || a === 'wide') as Kind[];
  const kinds: Kind[] = only.length ? only : args.includes('--tall') ? ['wide', 'tall'] : ['wide'];
  const videos = nos.length ? nos.map(scenarioByNo) : SCENARIOS;

  need('ffmpeg', ['-version']);
  need('docker', ['--version']);
  const local = localSupabase();
  Object.assign(process.env, { VIDEOS_SUPABASE_URL: local.url, VIDEOS_SERVICE_ROLE_KEY: local.service, VIDEOS_DB_CONTAINER: local.container });
  if (!noBuild) await buildApp(local);
  fs.mkdirSync(OUT, { recursive: true });
  const app = await startApp(local);
  const results: Result[] = [];
  try {
    for (const sc of videos) results.push(...(await makeVideo(sc, kinds)));
  } finally {
    app.kill();
  }
  // One report for all of them: a run of some of them replaces only their own lines.
  const file = path.join(OUT, 'report.json');
  const before: Result[] = fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, 'utf8')) as { results: Result[] }).results : [];
  const merged = [...before.filter((b) => !results.some((r) => r.video === b.video && r.size === b.size)), ...results]
    .sort((a, b) => a.video.localeCompare(b.video) || b.size.localeCompare(a.size));
  fs.writeFileSync(file, JSON.stringify({ at: new Date().toISOString(), results: merged }, null, 1));
  const bad = results.filter((r) => r.problems.length);
  console.log(`\n${results.length - bad.length} of ${results.length} videos pass; the files and their sheets are in videos/out/`);
  if (bad.length) process.exit(1);
}

main().catch((e) => { console.error((e as Error).message); process.exit(1); });
