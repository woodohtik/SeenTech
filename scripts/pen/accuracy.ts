/**
 * seen-measure-pen-task.md, phase 0: how well the pen reader reads real handwriting.
 *
 *   npx tsx scripts/pen/accuracy.ts                    the files in docs/founder/pen/ (outside git)
 *   npx tsx scripts/pen/accuracy.ts a.json b.json      these files
 *   npx tsx scripts/pen/accuracy.ts --write            ... and the result into docs/reports/pen-accuracy.md
 *   npx tsx scripts/pen/accuracy.ts --synthetic        machine-drawn digits: checks the path, decides nothing
 *   npx tsx scripts/pen/accuracy.ts --compare-mockup   the same ink through the mockup's own reader: must read the same
 *
 * The reader runs in Chromium (Playwright), the same code the app will run (src/lib/pen/), drawn
 * on a real canvas -- so the numbers are the browser's, not an imitation's. Each 1 2 3 set and each
 * ١ ٢ ٣ set is scored on its own (the task: ١ ٢ ٣ goes out only if it passes by itself).
 * The gate: 95% right the first time, and 1% or less wrong with no question.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';
import { chromium } from '@playwright/test';
import type { PenDecision, Reading, Stroke } from '../../src/lib/pen/readNumber';
import { parseSampleFile, PASS, PEN_PROMPTS, scoreReadings, type PenSampleFile, type PenScore } from '../../src/lib/pen/samples';
import { syntheticFiles } from './synthetic';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const SAMPLES_DIR = path.join(ROOT, 'docs', 'founder', 'pen');
const REPORT = path.join(ROOT, 'docs', 'reports', 'pen-accuracy.md');
const MOCKUP = path.join(ROOT, 'docs', 'tasks', 'reference', 'seen-measure-pen-mockup.html');

const args = process.argv.slice(2);
const flag = (f: string) => args.includes(f);
const named = args.filter((a) => !a.startsWith('--'));

function loadFiles(): PenSampleFile[] {
  if (flag('--synthetic')) return syntheticFiles();
  const files = named.length ? named : existsSync(SAMPLES_DIR) ? readdirSync(SAMPLES_DIR).filter((f) => f.endsWith('.json')).map((f) => path.join(SAMPLES_DIR, f)) : [];
  return files.map((f) => {
    try { return parseSampleFile(readFileSync(f, 'utf8')); } catch (e) { throw new Error(`${f}: ${(e as Error).message}`); }
  });
}

/** src/lib/pen as one script for the page: window.penRead(strokes, set). */
async function readerScript(): Promise<string> {
  const out = await build({
    stdin: {
      contents: `
        import { createPenReader, penDecision } from './src/lib/pen/readNumber';
        import { createDigitClassifier } from './src/lib/pen/digits';
        import model from './src/lib/pen/penModel.json';
        const canvas = document.createElement('canvas'); canvas.width = canvas.height = 28;
        const read = createPenReader(createDigitClassifier(model, canvas));
        window.penRead = (strokes, set) => { const reading = read(strokes, set); return { reading, decision: penDecision(reading) }; };`,
      resolveDir: ROOT, loader: 'ts',
    },
    bundle: true, format: 'iife', write: false, logLevel: 'silent',
  });
  return out.outputFiles[0].text;
}

type Row = { file: PenSampleFile; id: string; reading: Reading; decision: PenDecision };
declare global { interface Window { penRead: (s: Stroke[], set: string) => { reading: Reading; decision: PenDecision } } }

async function readAll(files: PenSampleFile[]): Promise<Row[]> {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent('<!doctype html><html><body></body></html>');
    await page.addScriptTag({ content: await readerScript() });
    const rows: Row[] = [];
    for (const file of files) {
      const got = await page.evaluate(([samples, set]) => samples.map((s) => ({ id: s.id, ...window.penRead(s.strokes, set) })), [file.samples, file.set] as const);
      for (const g of got) rows.push({ file, ...g });
    }
    return rows;
  } finally {
    await browser.close();
  }
}

/** The mockup's own reader on the same ink: the port must read exactly as it does. */
async function compareWithMockup(files: PenSampleFile[], rows: Row[]): Promise<number> {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
    await page.goto(`file://${MOCKUP.replace(/\\/g, '/')}?off`);
    // PEN is a top-level const of the mockup's script: a script of the page's own can reach it.
    await page.addScriptTag({ content: 'window.__mockupPen = PEN;' });
    let differ = 0;
    for (const file of files) {
      const theirs = await page.evaluate(([samples, set]) => samples.map((s) => (window as unknown as { __mockupPen: { read: (a: unknown, b: string) => Reading } }).__mockupPen.read(s.strokes, set)), [file.samples, file.set] as const);
      const ours = rows.filter((r) => r.file === file);
      theirs.forEach((t, i) => {
        const o = ours[i].reading;
        if (t.text !== o.text || Math.abs(t.p - o.p) > 1e-6 || t.alts.join('|') !== o.alts.join('|')) {
          differ++;
          console.log(`  differs: ${file.writer} ${ours[i].id}: mockup «${t.text}» ${t.p.toFixed(3)} / port «${o.text}» ${o.p.toFixed(3)}`);
        }
      });
    }
    return differ;
  } finally {
    await browser.close();
  }
}

const pct = (n: number, of: number) => (of ? `${((100 * n) / of).toFixed(1)}%` : '-');
const line = (label: string, s: PenScore) =>
  `| ${label} | ${s.total} | ${s.right} (${pct(s.right, s.total)}) | ${s.wrongSilent} (${pct(s.wrongSilent, s.total)}) | ${s.asked} (${s.askedWithAnswer} بالجواب) | ${s.unread} | ${s.pass ? 'نجح' : 'ما نجح'} |`;
const HEAD = '| | المقاسات | صح من أول مرة | غلط بدون سؤال | سأل | ما قدر يقرا | البوابة |\n|---|---|---|---|---|---|---|';
const FORM_AR: Record<string, string> = { whole: 'رقم كامل', slash: 'كسر مايل', stacked: 'كسر فوق بعض', decimal: 'فاصلة' };

function report(rows: Row[], synthetic: boolean): string {
  const out: string[] = [
    '# دقة القراءة بالقلم (seen-measure-pen-task.md، المرحلة 0)', '',
    synthetic ? '> **أرقام مرسومة آلياً:** تتأكد إن المسار يشتغل، وما تحسم البوابة.' : `> من ${new Set(rows.map((r) => r.file.writer)).size} كاتب، ${rows.length} مقاس.`,
    '', `البوابة: ${PASS.right * 100}% صح من أول مرة، و${PASS.wrongSilent * 100}% أو أقل غلط بدون سؤال.`, '',
  ];
  for (const set of ['w', 'a'] as const) {
    const mine = rows.filter((r) => r.file.set === set);
    if (!mine.length) continue;
    const score = (rs: Row[]) => scoreReadings(rs.map((r) => ({ id: r.id, decision: r.decision })));
    const all = score(mine);
    out.push(`## ${set === 'w' ? '1 2 3' : '١ ٢ ٣'}: ${all.pass ? 'نجح' : 'ما نجح'}`, '', HEAD, line('الكل', all));
    for (const w of [...new Set(mine.map((r) => r.file.writer))]) out.push(line(w, score(mine.filter((r) => r.file.writer === w))));
    for (const f of Object.keys(FORM_AR)) {
      const ids = new Set(PEN_PROMPTS.filter((p) => p.form === f).map((p) => p.id));
      out.push(line(FORM_AR[f], score(mine.filter((r) => ids.has(r.id)))));
    }
    if (all.wrong.length) {
      out.push('', '**انقرت غلط بدون سؤال:**', '');
      for (const w of all.wrong) out.push(`- ${w.id}: المكتوب ${w.expected}، انقرا ${w.read}`);
    }
    out.push('');
  }
  return out.join('\n');
}

async function main() {
  const files = loadFiles();
  if (!files.length) {
    console.log(`[pen] no samples: put the files from /measurements/pen-samples in ${path.relative(ROOT, SAMPLES_DIR)}/ (or pass them, or --synthetic)`);
    process.exit(1);
  }
  const rows = await readAll(files);
  const text = report(rows, flag('--synthetic'));
  console.log(text);
  if (flag('--compare-mockup')) {
    const differ = await compareWithMockup(files, rows);
    console.log(differ ? `[pen] the port and the mockup read ${differ} measurement(s) differently` : `[pen] the port reads all ${rows.length} exactly as the mockup does`);
    if (differ) process.exitCode = 1;
  }
  if (flag('--write')) {
    if (flag('--synthetic')) throw new Error('[pen] machine-drawn digits decide nothing: the report is written from real samples only');
    writeFileSync(REPORT, `${text}\n`);
    console.log(`[pen] wrote ${path.relative(ROOT, REPORT)}`);
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
