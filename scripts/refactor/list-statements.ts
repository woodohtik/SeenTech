/**
 * Lists a file's top-level statements -- first and last line, and the start of
 * each -- to pick the line ranges for move-routes.ts (seen-split-large-files-task.md).
 *
 *   npx tsx scripts/refactor/list-statements.ts server.ts
 */
import fs from 'node:fs';
import ts from 'typescript';
const file = process.argv[2];
const text = fs.readFileSync(file, 'utf8');
const src = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
for (const s of src.statements) {
  if (ts.isImportDeclaration(s)) continue;
  const line = src.getLineAndCharacterOfPosition(s.getStart(src)).line + 1;
  const end = src.getLineAndCharacterOfPosition(s.getEnd()).line + 1;
  console.log(`${line}-${end} ${s.getText(src).split('\n')[0].slice(0, 90)}`);
}
