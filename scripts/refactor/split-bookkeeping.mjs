/**
 * The bookkeeping after a split (seen-split-large-files-task.md), the same way every time:
 *
 *   node scripts/refactor/split-bookkeeping.mjs <original> <new-file>...
 *
 * 1. ESLint: the warnings of the original as it is in HEAD against the original
 *    and the new files now, by rule and message. A move carries its warnings
 *    along; any difference is printed (and exits 1).
 * 2. size-budget.json: a new file still over 400 lines (out of a capped file)
 *    gets a cap at its size; then every cap is tightened.
 * 3. modalRatchet.baseline.json: the hand-built window count moves with the
 *    code -- the original's number goes down, each new file gets its own,
 *    the total stays the same (exits 1 if it does not).
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const [original, ...fresh] = process.argv.slice(2);
if (!original || !fresh.length) {
  console.error('usage: split-bookkeeping.mjs <original> <new-file>...');
  process.exit(2);
}
let failed = false;

// 1. Warnings, before and after.
const key = (m) => `${m.ruleId} ${m.message.replace(/\d+/g, '#')}`;
const tally = (results) => {
  const c = {};
  for (const r of results) for (const m of r.messages) c[key(m)] = (c[key(m)] || 0) + 1;
  return c;
};
const eslint = (args, input) => {
  try {
    return JSON.parse(execFileSync('npx', ['eslint', '-f', 'json', ...args], { input, encoding: 'utf8', shell: true, maxBuffer: 64 * 1024 * 1024 }));
  } catch (e) {
    return JSON.parse(e.stdout);
  }
};
const before = tally(eslint(['--stdin', '--stdin-filename', original], execFileSync('git', ['show', `HEAD:${original}`], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })));

// 2. The size budget (before the lint "after": a capped file is exempt from max-lines).
const budgetPath = 'docs/refactor/size-budget.json';
const budget = JSON.parse(fs.readFileSync(budgetPath, 'utf8'));
const lines = (f) => { const t = fs.readFileSync(f, 'utf8'); return t.split('\n').length - (t.endsWith('\n') ? 1 : 0); };
for (const f of fresh) {
  if (f.endsWith('.ts') || f.endsWith('.tsx')) {
    const n = lines(f);
    if (n > 400 && budget[f] === undefined) { budget[f] = n; console.log(`cap for ${f}: ${n} (out of a capped file)`); }
  }
}
fs.writeFileSync(budgetPath, JSON.stringify(budget, null, 2) + '\n', 'utf8');
console.log(execFileSync('node', ['scripts/check-file-sizes.mjs', '--tighten'], { encoding: 'utf8' }).trim());

const after = tally(eslint([original, ...fresh]));
const diffs = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((k) => (before[k] || 0) !== (after[k] || 0));
if (diffs.length) {
  failed = true;
  console.log('\nwarnings that did not move with the code:');
  for (const k of diffs) console.log(`  ${(after[k] || 0) - (before[k] || 0) > 0 ? '+' : ''}${(after[k] || 0) - (before[k] || 0)} ${k}`);
} else {
  console.log(`warnings: the same ${Object.values(after).reduce((a, b) => a + b, 0)}, moved with their code`);
}

// 3. The hand-built window ratchet.
const ratchetPath = 'scripts/modalRatchet.baseline.json';
const ratchet = JSON.parse(fs.readFileSync(ratchetPath, 'utf8'));
const layers = (f) => (fs.readFileSync(f, 'utf8').match(/fixed inset-0/g) || []).length;
const was = ratchet[original] || 0;
const now = layers(original) + fresh.filter((f) => f.endsWith('.tsx')).reduce((s, f) => s + layers(f), 0);
if (was || now) {
  if (now > was) { failed = true; console.log(`\nhand-built windows: ${now}, were ${was} -- a split may not add one`); }
  const out = {};
  for (const [k, v] of Object.entries(ratchet)) {
    if (k === original) {
      if (layers(original)) out[k] = layers(original);
      for (const f of fresh) if (f.endsWith('.tsx') && layers(f)) out[f] = layers(f);
    } else out[k] = v;
  }
  fs.writeFileSync(ratchetPath, JSON.stringify(out, null, 2) + '\n', 'utf8');
  console.log(`hand-built windows: ${was} before, ${now} after (moved with their code)`);
}
process.exit(failed ? 1 : 0);
