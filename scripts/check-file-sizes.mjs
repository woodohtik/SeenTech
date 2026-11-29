/**
 * The large-file ratchet (seen-split-large-files-task.md, phase 0).
 *
 * docs/refactor/size-budget.json holds a line cap for every source file that
 * was over 400 lines when the task began. A file may shrink, never grow past
 * its cap; any other file may not pass 800 lines. Each split lowers the cap:
 *
 *   node scripts/check-file-sizes.mjs            -> fails on a file over its cap
 *   node scripts/check-file-sizes.mjs --tighten  -> lowers every cap to the file's size now (never raises one)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const BUDGET_PATH = path.join(ROOT, 'docs', 'refactor', 'size-budget.json');
export const NEW_FILE_MAX = 800;

const isSource = (rel) => /\.(ts|tsx)$/.test(rel) && !/\.test\.(ts|tsx)$/.test(rel) && !rel.endsWith('.d.ts');

/** Every source file the ratchet watches: src/** and server.ts, as repo-relative posix paths. */
export function sourceFiles(root = ROOT) {
  const out = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name === 'node_modules' || e.name.startsWith('.') || e.name === 'graphify-out') continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else {
        const rel = path.relative(root, full).split(path.sep).join('/');
        if (isSource(rel)) out.push(rel);
      }
    }
  };
  walk(path.join(root, 'src'));
  if (fs.existsSync(path.join(root, 'server.ts'))) out.push('server.ts');
  return out.sort();
}

export const countLines = (text) => (text.length === 0 ? 0 : text.split('\n').length - (text.endsWith('\n') ? 1 : 0));

/** The files over their cap, or over 800 lines with no cap. */
export function findViolations(sizes, budget) {
  const bad = [];
  for (const [file, lines] of Object.entries(sizes)) {
    const cap = budget[file];
    if (cap !== undefined) {
      if (lines > cap) bad.push({ file, lines, cap, why: 'over its cap' });
    } else if (lines > NEW_FILE_MAX) {
      bad.push({ file, lines, cap: NEW_FILE_MAX, why: 'a file with no cap may not pass 800 lines' });
    }
  }
  return bad;
}

/** Every cap lowered to the file's size now; never raised; a removed file drops out. */
export function tighten(sizes, budget) {
  const next = {};
  for (const [file, cap] of Object.entries(budget)) {
    if (sizes[file] === undefined) continue;
    next[file] = Math.min(cap, sizes[file]);
  }
  return next;
}

export function measure(root = ROOT) {
  return Object.fromEntries(sourceFiles(root).map((f) => [f, countLines(fs.readFileSync(path.join(root, f), 'utf8'))]));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const sizes = measure();
  const budget = JSON.parse(fs.readFileSync(BUDGET_PATH, 'utf8'));
  if (process.argv.includes('--tighten')) {
    const next = tighten(sizes, budget);
    fs.writeFileSync(BUDGET_PATH, JSON.stringify(next, null, 2) + '\n', 'utf8');
    const lowered = Object.keys(next).filter((f) => next[f] < budget[f]);
    console.log(`caps lowered: ${lowered.length ? lowered.map((f) => `${f} ${budget[f]} -> ${next[f]}`).join(', ') : 'none'}`);
  }
  const bad = findViolations(sizes, JSON.parse(fs.readFileSync(BUDGET_PATH, 'utf8')));
  if (bad.length) {
    for (const b of bad) console.error(`✖ ${b.file}: ${b.lines} lines, cap ${b.cap} (${b.why})`);
    console.error('\nSplit the file (docs/refactor/HOW-TO-REVIEW.md) -- the cap only goes down.');
    process.exit(1);
  }
  console.log(`file sizes OK (${Object.keys(sizes).length} files, ${Object.keys(budget).length} with a cap)`);
}
