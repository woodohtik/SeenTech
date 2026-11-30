/**
 * Before/after for a split (seen-split-large-files-task.md, phase 0).
 *
 * The golden screenshot step (zz-screens, zz-screens-verticals) saves each
 * screen twice: a .png and its accessibility tree (.yml) -- every heading,
 * button, field, row and text the screen shows. A split that only moves code
 * leaves every tree as it was. This compares two sets of trees, with the
 * values that differ on every run masked (the build number, dates, times,
 * the test shop's random SKUs, barcodes and short order ids), and the layout guard's warnings.
 *
 *   node scripts/refactor/compare-screens.mjs <before-dir> <after-dir> [--layout <before.json> <after.json>]
 *
 * <dir> is a golden-screens/<label> folder (its 400/820/1280/1700 and verticals/ inside).
 * Exit 1 on any difference; the lines that differ are printed.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** What differs between two runs of the same code. */
export const MASKS = [
  [/[0-9a-f]{7}-\d{12}/g, '<build>'],
  [/\d{4}-\d{2}-\d{2}(T[\d:.]+Z?)?/g, '<date>'],
  // 29/11/2026, also as Arabic dates write it, with the right-to-left mark: 29‏/11‏/2026.
  [/\d{1,2}‏?\/\d{1,2}‏?\/\d{4}/g, '<date>'],
  [/\d{1,2}:\d{2}(:\d{2})?(\s?[صم]|\s?[AP]M)?/g, '<time>'],
  [/\d{1,2} (يناير|فبراير|مارس|أبريل|مايو|يونيو|يوليو|أغسطس|سبتمبر|أكتوبر|نوفمبر|ديسمبر)( \d{4})?/g, '<date>'],
  // A run on another day: the weekday names move (a chart's days, the best day, a delivery date).
  [/(الأحد|الاثنين|الثلاثاء|الأربعاء|الخميس|الجمعة|السبت)/g, '<day>'],
  [/(SKU|باركود|الباركود)(:?\s*)\d{6,}/g, '$1$2<sku>'],
  [/#[0-9A-F]{6}\b/g, '#<id>'],
  [/\b\d{8,}\b/g, '<code>'],
];

export const mask = (text) => MASKS.reduce((t, [re, to]) => t.replace(re, to), text);

/** Every .yml under dir, as relative posix paths. */
export function trees(dir) {
  const out = [];
  const walk = (d) => {
    if (!fs.existsSync(d)) return;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) walk(full);
      else if (e.name.endsWith('.yml')) out.push(path.relative(dir, full).split(path.sep).join('/'));
    }
  };
  walk(dir);
  return out.sort();
}

/** Lines of a in not in b and the other way, each counted as often as it appears. */
export function lineDiff(a, b) {
  const count = new Map();
  for (const l of b.split('\n')) count.set(l, (count.get(l) || 0) + 1);
  const gone = [];
  for (const l of a.split('\n')) {
    const n = count.get(l) || 0;
    if (n > 0) count.set(l, n - 1); else gone.push(l);
  }
  const fresh = [];
  for (const l of b.split('\n')) {
    const n = count.get(l) || 0;
    if (n > 0) { fresh.push(l); count.set(l, n - 1); }
  }
  return { gone, fresh };
}

/** The screens that differ between two folders of trees. */
export function compareTrees(beforeDir, afterDir) {
  const before = trees(beforeDir);
  const after = trees(afterDir);
  const onlyBefore = before.filter((f) => !after.includes(f));
  const onlyAfter = after.filter((f) => !before.includes(f));
  const changed = [];
  for (const f of before.filter((x) => after.includes(x))) {
    const a = mask(fs.readFileSync(path.join(beforeDir, f), 'utf8'));
    const b = mask(fs.readFileSync(path.join(afterDir, f), 'utf8'));
    if (a !== b) {
      const d = lineDiff(a, b);
      // Same lines, another order (a list sorted by a time) is still a difference worth a look.
      changed.push({ file: f, ...d });
    }
  }
  return { compared: before.length, onlyBefore, onlyAfter, changed };
}

/** The layout guard's findings, as sorted "width screen level check" keys. */
export const layoutKeys = (report) => report.map((r) => `${r.width} ${r.screen} ${r.level} ${r.check}`).sort();

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const li = args.indexOf('--layout');
  const [beforeDir, afterDir] = args;
  let failed = false;
  const r = compareTrees(beforeDir, afterDir);
  console.log(`screens compared: ${r.compared}`);
  if (r.onlyBefore.length) { failed = true; console.log(`\nonly before (a screen that no longer opens?):\n  ${r.onlyBefore.join('\n  ')}`); }
  if (r.onlyAfter.length) { failed = true; console.log(`\nonly after (a screen that did not open before?):\n  ${r.onlyAfter.join('\n  ')}`); }
  for (const c of r.changed) {
    failed = true;
    console.log(`\n${c.file}:`);
    for (const l of c.gone.slice(0, 15)) console.log(`  - ${l}`);
    for (const l of c.fresh.slice(0, 15)) console.log(`  + ${l}`);
    if (!c.gone.length && !c.fresh.length) console.log('  (same lines, another order)');
  }
  if (li >= 0) {
    const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
    const d = lineDiff(layoutKeys(read(args[li + 1])).join('\n'), layoutKeys(read(args[li + 2])).join('\n'));
    const fails = read(args[li + 2]).filter((x) => x.level === 'fail').length;
    console.log(`\nlayout guard: ${fails} fails after; ${d.gone.length} findings gone, ${d.fresh.length} new`);
    for (const l of d.fresh) console.log(`  + ${l}`);
    if (fails || d.fresh.length) failed = true;
  }
  console.log(failed ? '\nDIFFERENT -- read the lines above.' : '\nSAME: every screen shows what it showed before.');
  process.exit(failed ? 1 : 0);
}
