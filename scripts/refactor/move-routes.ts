/**
 * Moves blocks of server.ts -- route registrations and the helpers beside them --
 * to a route module, as text (seen-split-large-files-task.md, wave B).
 *
 *   npx tsx scripts/refactor/move-routes.ts <from> <to> <registerName>:<firstLine>-<lastLine> [<registerName>:<a>-<b> ...]
 *
 * For each block (every top-level statement that starts on a line in the range):
 * - the route registrations (`app.get(...)`, `app.post(...)`, `app.use(...)` ...)
 *   go, in order and untouched, into `export function <registerName>(app: express.Express) { ... }`;
 * - the other statements (functions, constants, types) go to the module's top level, in order;
 * - <from> gets `<registerName>(app);` where the block's first statement was, so Express
 *   registers the same routes in the same order (scripts/check-routes.ts proves it).
 * <to> may exist: the module's new blocks are appended to it (a group whose routes are
 * not side by side gets one register function per block, each called in its own place).
 *
 * It stops, and changes nothing, when:
 * - the moved code uses a top-level name that stays in <from> (move it to a shared module first);
 * - a moved constant reads process.env when the module loads -- an import runs before
 *   server.ts's dotenv.config(), so that read would happen earlier than it does today;
 * - a statement in the range is neither a declaration nor an `app.*` registration.
 */
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const kindOf = (file: string) => (file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
const parse = (file: string, text: string) => ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kindOf(file));

const declaredNames = (s: ts.Statement): string[] => {
  if (ts.isVariableStatement(s)) return s.declarationList.declarations.flatMap((d) => (ts.isIdentifier(d.name) ? [d.name.text] : []));
  if ((ts.isFunctionDeclaration(s) || ts.isClassDeclaration(s) || ts.isInterfaceDeclaration(s) || ts.isTypeAliasDeclaration(s) || ts.isEnumDeclaration(s)) && s.name) return [s.name.text];
  return [];
};

const isAppCall = (s: ts.Statement) =>
  ts.isExpressionStatement(s) && ts.isCallExpression(s.expression) &&
  ts.isPropertyAccessExpression(s.expression.expression) &&
  ts.isIdentifier(s.expression.expression.expression) && s.expression.expression.expression.text === 'app';

function usedNames(nodes: ts.Node[]): Set<string> {
  const out = new Set<string>();
  const visit = (n: ts.Node) => {
    if (ts.isIdentifier(n)) {
      const p = n.parent;
      const isPropName =
        (p && ts.isPropertyAccessExpression(p) && p.name === n) ||
        (p && ts.isPropertyAssignment(p) && p.name === n) ||
        (p && ts.isPropertySignature(p) && p.name === n) ||
        (p && ts.isMethodDeclaration(p) && p.name === n) ||
        (p && ts.isQualifiedName(p) && p.right === n);
      if (!isPropName) out.add(n.text);
    }
    if (ts.isShorthandPropertyAssignment(n)) out.add(n.name.text);
    ts.forEachChild(n, visit);
  };
  nodes.forEach(visit);
  return out;
}

/** A top-level constant whose value is computed when the module loads and reads process.env. */
function readsEnvAtLoad(s: ts.Statement, src: ts.SourceFile): boolean {
  if (!ts.isVariableStatement(s)) return false;
  return s.declarationList.declarations.some((d) => {
    const init = d.initializer;
    if (!init || ts.isArrowFunction(init) || ts.isFunctionExpression(init)) return false;
    let found = false;
    const visit = (n: ts.Node) => {
      if (found) return;
      // A read inside a function the constant holds runs later, when it is called.
      if (ts.isArrowFunction(n) || ts.isFunctionExpression(n) || ts.isFunctionDeclaration(n) || ts.isMethodDeclaration(n)) return;
      if (ts.isPropertyAccessExpression(n) && n.getText(src).startsWith('process.env')) found = true;
      ts.forEachChild(n, visit);
    };
    visit(init);
    return found;
  });
}

const repoint = (spec: string, fromDir: string, toDir: string) => {
  if (!spec.startsWith('.')) return spec;
  let rel = path.relative(toDir, path.resolve(fromDir, spec)).split(path.sep).join('/');
  if (!rel.startsWith('.')) rel = './' + rel;
  return rel;
};

function importNames(imp: ts.ImportDeclaration): string[] {
  const c = imp.importClause;
  if (!c) return [];
  const nb = c.namedBindings;
  return [
    ...(c.name ? [c.name.text] : []),
    ...(nb && ts.isNamespaceImport(nb) ? [nb.name.text] : []),
    ...(nb && ts.isNamedImports(nb) ? nb.elements.map((e) => e.name.text) : []),
  ];
}

function pruneImport(imp: ts.ImportDeclaration, keep: (n: string) => boolean, spec: string, src: ts.SourceFile): string | null {
  const c = imp.importClause;
  if (!c) return null;
  const quote = imp.moduleSpecifier.getText(src)[0];
  const parts: string[] = [];
  if (c.name && keep(c.name.text)) parts.push(c.name.text);
  const nb = c.namedBindings;
  if (nb && ts.isNamespaceImport(nb) && keep(nb.name.text)) parts.push(`* as ${nb.name.text}`);
  if (nb && ts.isNamedImports(nb)) {
    const named = nb.elements.filter((e) => keep(e.name.text)).map((e) => e.getText(src));
    if (named.length) parts.push(`{ ${named.join(', ')} }`);
  }
  if (!parts.length) return null;
  return `import ${c.isTypeOnly ? 'type ' : ''}${parts.join(', ')} from ${quote}${spec}${quote};`;
}

const indent = (text: string) => text.split('\n').map((l) => (l.length ? '  ' + l : l)).join('\n');

function main() {
  const [fromPath, toPath, ...blocks] = process.argv.slice(2);
  const specs = blocks.map((b) => {
    const m = /^(\w+):(\d+)-(\d+)$/.exec(b);
    if (!m) throw new Error(`a block is <registerName>:<firstLine>-<lastLine>, not ${b}`);
    return { fn: m[1], first: Number(m[2]), last: Number(m[3]) };
  });

  const text = fs.readFileSync(fromPath, 'utf8');
  const src = parse(fromPath, text);
  const lineOf = (s: ts.Statement) => src.getLineAndCharacterOfPosition(s.getStart(src)).line + 1;
  const stmts = [...src.statements];
  const imports = stmts.filter(ts.isImportDeclaration);

  const picked = specs.map((sp) => ({ ...sp, stmts: stmts.filter((s) => !ts.isImportDeclaration(s) && lineOf(s) >= sp.first && lineOf(s) <= sp.last) }));
  const moving = picked.flatMap((p) => p.stmts);
  const problems: string[] = [];
  for (const p of picked) {
    if (!p.stmts.length) problems.push(`${p.fn}: no statement starts in lines ${p.first}-${p.last}`);
    for (const s of p.stmts) {
      if (!isAppCall(s) && !declaredNames(s).length) problems.push(`${p.fn}: line ${lineOf(s)} is neither a declaration nor an app.* registration`);
      if (readsEnvAtLoad(s, src)) problems.push(`${p.fn}: line ${lineOf(s)} reads process.env when the module loads (before dotenv.config) -- keep it lazy first`);
    }
  }
  const movedNames = new Set(moving.flatMap(declaredNames));
  const movedUses = usedNames(moving);
  const staying = stmts.filter((s) => !moving.includes(s) && !ts.isImportDeclaration(s));
  const localTop = new Set(staying.flatMap(declaredNames));
  const needsLocal = [...movedUses].filter((n) => localTop.has(n) && !movedNames.has(n) && n !== 'app');
  if (needsLocal.length) problems.push(`the moved code uses top-level names that stay in ${fromPath}: ${needsLocal.join(', ')}`);
  // A moved helper the code left behind still uses: export it and import it back.
  const restUsesNow = usedNames(staying);
  const exportBack = [...movedNames].filter((n) => restUsesNow.has(n));
  if (problems.length) {
    for (const p of problems) console.error(`✖ ${p}`);
    process.exit(1);
  }

  const fromDir = path.dirname(fromPath);
  const toDir = path.dirname(toPath);
  // A dynamic import("./src/server/x.ts") is relative to the file it sits in: re-point it
  // from the new folder, or it breaks when the route runs. The only text a move changes.
  const repointDynamic = (t: string) => t.replace(/\bimport\((\s*)(['"])(\.[^'"]+)\2(\s*)\)/g, (_m, a, q, spec, b) => `import(${a}${q}${repoint(spec, fromDir, toDir)}${q}${b})`);
  const piece = (s: ts.Statement) => repointDynamic(text.slice(s.getFullStart(), s.getEnd()).replace(/^\n+/, ''));

  // The module: imports (merged with the existing file's), the helpers, the register functions.
  const existing = fs.existsSync(toPath) ? fs.readFileSync(toPath, 'utf8') : '';
  const needsExpress = true;
  const importLines = imports
    .map((imp) => pruneImport(imp, (n) => movedUses.has(n), repoint((imp.moduleSpecifier as ts.StringLiteral).text, fromDir, toDir), src))
    .filter((x): x is string => !!x);
  if (needsExpress && !importLines.some((l) => /from ['"]express['"]/.test(l))) importLines.unshift(`import type express from 'express';`);
  const helpers = moving.filter((s) => !isAppCall(s)).map(piece);
  const fns = picked.map((p) => {
    const routes = p.stmts.filter(isAppCall).map(piece);
    return `export function ${p.fn}(app: express.Express) {\n${indent(routes.join('\n'))}\n}`;
  });
  const exportLine = exportBack.length ? [`export { ${exportBack.join(', ')} };`] : [];
  let out: string;
  if (existing) {
    // Append: new imports the existing file lacks go after its last import.
    const ex = parse(toPath, existing);
    const have = new Set(ex.statements.filter(ts.isImportDeclaration).flatMap(importNames));
    const extra = importLines.filter((l) => {
      const names = (l.match(/import\s+(?:type\s+)?([^]*?)\s+from/)?.[1] || '').replace(/[{}*]/g, ' ').split(/[\s,]+/).filter((w) => w && w !== 'as');
      return names.some((n) => !have.has(n));
    });
    const lastImp = ex.statements.filter(ts.isImportDeclaration).pop();
    const at = lastImp ? lastImp.getEnd() : 0;
    out = existing.slice(0, at) + (extra.length ? '\n' + extra.join('\n') : '') + existing.slice(at).replace(/\n*$/, '\n');
    out += '\n' + [...helpers, ...fns, ...exportLine].join('\n\n') + '\n';
  } else {
    out = `${importLines.join('\n')}\n\n${[...helpers, ...fns, ...exportLine].join('\n\n')}\n`;
  }
  fs.mkdirSync(toDir, { recursive: true });
  fs.writeFileSync(toPath, out, 'utf8');

  // The original: each block's first statement becomes its register call; the rest of it goes.
  let res = text;
  const edits: { start: number; end: number; with: string }[] = [];
  for (const p of picked) {
    p.stmts.forEach((s, i) => {
      edits.push({ start: s.getFullStart(), end: s.getEnd(), with: i === 0 ? `\n\n${p.fn}(app);` : '' });
    });
  }
  for (const e of edits.sort((a, b) => b.start - a.start)) res = res.slice(0, e.start) + e.with + res.slice(e.end);
  // Imports: drop the names only the moved code used; add the module's.
  const rest = parse(fromPath, res);
  const restUses = usedNames(rest.statements.filter((s) => !ts.isImportDeclaration(s)));
  for (const imp of [...rest.statements.filter(ts.isImportDeclaration)].reverse()) {
    const names = importNames(imp);
    if (!names.some((n) => !restUses.has(n) && movedUses.has(n))) continue;
    const pruned = pruneImport(imp, (n) => restUses.has(n) || !movedUses.has(n), (imp.moduleSpecifier as ts.StringLiteral).text, rest);
    res = pruned === null ? res.slice(0, imp.getFullStart()) + res.slice(imp.getEnd()) : res.slice(0, imp.getStart(rest)) + pruned + res.slice(imp.getEnd());
  }
  let rel = path.relative(fromDir, toPath).split(path.sep).join('/').replace(/\.tsx?$/, '');
  if (!rel.startsWith('.')) rel = './' + rel;
  const ext = /\.tsx?$/.test(toPath) && fs.readFileSync(fromPath, 'utf8').match(/from ["'][^"']+\.ts["']/) ? '.ts' : '';
  const wanted = [...specs.map((s) => s.fn), ...exportBack];
  const after = parse(fromPath, res);
  const existingImp = after.statements.filter(ts.isImportDeclaration).find((i) => {
    const sp = (i.moduleSpecifier as ts.StringLiteral).text;
    return sp === rel || sp === rel + '.ts';
  });
  if (existingImp && existingImp.importClause?.namedBindings && ts.isNamedImports(existingImp.importClause.namedBindings)) {
    const have = existingImp.importClause.namedBindings.elements.map((e) => e.name.text);
    const all = [...have, ...wanted.filter((n) => !have.includes(n))];
    const q = existingImp.moduleSpecifier.getText(after);
    res = res.slice(0, existingImp.getStart(after)) + `import { ${all.join(', ')} } from ${q};` + res.slice(existingImp.getEnd());
  } else {
    const lastImp = after.statements.filter(ts.isImportDeclaration).pop();
    const at = lastImp ? lastImp.getEnd() : 0;
    res = res.slice(0, at) + `\nimport { ${wanted.join(', ')} } from "${rel}${ext}";` + res.slice(at);
  }
  fs.writeFileSync(fromPath, res, 'utf8');
  for (const p of picked) console.log(`${p.fn}: ${p.stmts.filter(isAppCall).length} registrations, ${p.stmts.filter((s) => !isAppCall(s)).length} helpers -> ${toPath}`);
}

main();
