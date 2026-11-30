/**
 * Proof that a split only moved code (seen-split-large-files-task.md).
 *
 * Every line the change removes must come back, word for word (indentation
 * aside), among the lines it adds -- in the new file the code moved to.
 * What does not is listed for the reviewer: imports, exports and props are
 * expected there; a line of logic is not.
 *
 *   node scripts/refactor/check-moved.mjs                 -> the working tree (and new files) against HEAD
 *   node scripts/refactor/check-moved.mjs HEAD~1 HEAD     -> one commit
 *   add --strict to fail when a removed line other than an import or export did not come back
 *
 * It reads the diff with no context (-U0), across every file of the change.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// A move re-points a relative dynamic import("./x") from its new folder; that path is
// compared by the bundle build (esbuild fails on one that does not resolve), not here.
const norm = (line) => line.trim()
  .replace(/\bimport\((\s*)(['"])\.[^'"]*\2(\s*)\)/g, 'import(<relative path>)')
  // The path alone on its line: a dynamic import written over three lines.
  .replace(/^(['"])\.\.?\/[^'"]*\1,?$/, '<relative path>');
const isTrivial = (l) => l === '' || /^[{}()[\];,]*$/.test(l) || l.startsWith('//') || l.startsWith('*') || l.startsWith('/*');
export const isImportExport = (l) => /^(import\b|export\b|} from ['"])/.test(l) || /^(type\s+)?\w+(\s+as\s+\w+)?,?$/.test(l)
  // `const { x } = await import("./path")`: a move re-points the path, nothing else.
  || /^(const|let)\s+[{\w][^=]*=\s*await import\((['"])\.[^'"]+\2\);?$/.test(l);

/** Parse `git diff -U0` text into removed and added lines (normalised, non-trivial). */
export function parseDiff(text) {
  const removed = [];
  const added = [];
  let file = '';
  for (const raw of text.split('\n')) {
    if (raw.startsWith('+++ ')) { file = raw.slice(6); continue; }
    if (raw.startsWith('--- ') || raw.startsWith('diff ') || raw.startsWith('@@') || raw.startsWith('index ') || raw.startsWith('new file')) continue;
    if (raw.startsWith('-')) { const l = norm(raw.slice(1)); if (!isTrivial(l)) removed.push({ file, line: l }); }
    else if (raw.startsWith('+')) { const l = norm(raw.slice(1)); if (!isTrivial(l)) added.push({ file, line: l }); }
  }
  return { removed, added };
}

/** Removed lines that came back nowhere, and added lines that came from nowhere (each line counted as often as it appears). */
export function unmatched({ removed, added }) {
  const pool = new Map();
  for (const a of added) pool.set(a.line, (pool.get(a.line) || 0) + 1);
  const lost = [];
  for (const r of removed) {
    const n = pool.get(r.line) || 0;
    if (n > 0) pool.set(r.line, n - 1); else lost.push(r);
  }
  const fresh = [];
  for (const a of added) {
    const n = pool.get(a.line) || 0;
    if (n > 0) { fresh.push(a); pool.set(a.line, n - 1); }
  }
  return { lost, fresh };
}

/** A new, untracked file as a diff where every line is added. */
const asAdded = (file) => `+++ b/${file}\n` + fs.readFileSync(file, 'utf8').split('\n').map((l) => `+${l}`).join('\n');

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const strict = process.argv.includes('--strict');
  const range = args.length ? args : ['HEAD'];
  let text = execFileSync('git', ['diff', '-U0', '--no-color', '--no-renames', ...range], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (!args.length) {
    // Untracked new files count as added: the moved code usually lands in one.
    const untracked = execFileSync('git', ['ls-files', '--others', '--exclude-standard', 'src', 'server.ts'], { encoding: 'utf8' }).split('\n').filter(Boolean);
    // Only new source files: a stray untracked test or note is not part of a split.
    const fresh = untracked.filter((f) => /\.(ts|tsx)$/.test(f) && !/\.test\.(ts|tsx)$/.test(f));
    if (fresh.length) console.log(`new files counted: ${fresh.join(', ')}`);
    for (const f of fresh) text += '\n' + asAdded(f);
  }
  const parsed = parseDiff(text);
  const { lost, fresh } = unmatched(parsed);
  const lostLogic = lost.filter((l) => !isImportExport(l.line));
  const freshLogic = fresh.filter((l) => !isImportExport(l.line));
  console.log(`removed ${parsed.removed.length} lines, ${parsed.removed.length - lost.length} came back word for word.`);
  const show = (title, rows) => {
    if (!rows.length) return;
    console.log(`\n${title} (${rows.length}):`);
    for (const r of rows.slice(0, 200)) console.log(`  ${r.file}: ${r.line}`);
    if (rows.length > 200) console.log(`  ... and ${rows.length - 200} more`);
  };
  show('removed and NOT come back -- other than imports/exports', lostLogic);
  show('added and new -- other than imports/exports (props, call sites)', freshLogic);
  if (strict && lostLogic.length) process.exit(1);
}
