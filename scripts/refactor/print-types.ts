/**
 * Prints the type of each name as the TypeScript checker sees it at a line of a file
 * (seen-split-large-files-task.md, waves C and D): the exact types for a moved
 * function's parameters, without guessing.
 *
 *   npx tsx scripts/refactor/print-types.ts <file> <line> <name>[,<name>...]
 */
import path from 'node:path';
import ts from 'typescript';

const [file, lineArg, namesArg] = process.argv.slice(2);
const root = process.cwd();
const configPath = ts.findConfigFile(root, ts.sys.fileExists, 'tsconfig.json')!;
const cfg = ts.parseJsonConfigFileContent(ts.readConfigFile(configPath, ts.sys.readFile).config, ts.sys, root);
const prog = ts.createProgram({ rootNames: [path.resolve(file)], options: { ...cfg.options, noEmit: true } });
const checker = prog.getTypeChecker();
const src = prog.getSourceFile(path.resolve(file))!;
const line = Number(lineArg) - 1;
const names = new Set(namesArg.split(','));
const seen = new Map<string, string>();
const visit = (n: ts.Node) => {
  if (ts.isIdentifier(n) && names.has(n.text) && !seen.has(n.text) && src.getLineAndCharacterOfPosition(n.getStart(src)).line >= line) {
    const sym = checker.getSymbolAtLocation(n);
    if (sym) seen.set(n.text, checker.typeToString(checker.getTypeOfSymbolAtLocation(sym, n), undefined, ts.TypeFormatFlags.NoTruncation | ts.TypeFormatFlags.UseFullyQualifiedType));
  }
  ts.forEachChild(n, visit);
};
visit(src);
for (const n of names) console.log(`${n}: ${seen.get(n) ?? '(not found)'}`);
