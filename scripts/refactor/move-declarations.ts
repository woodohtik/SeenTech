/**
 * Moves top-level declarations from one file to a new one, as text, without
 * touching a line of them (seen-split-large-files-task.md, waves A and C).
 *
 *   npx tsx scripts/refactor/move-declarations.ts <from> <to> <Name>[,<Name>...] [--default <Name>]
 *
 * - The declarations (with the comments above them) are cut from <from> and
 *   written to <to> in the same order, followed by their export: `export
 *   default <Name>` for --default, `export { ... }` for the others.
 * - <to> gets the import lines of <from> it needs -- only the names its code
 *   uses, the relative paths re-pointed from its own folder.
 * - <from> gets one import of the moved names after its last import, and loses
 *   the import names nothing in it uses any more.
 * - A top-level name of <from> the moved code still uses (a helper, a
 *   constant) is printed and stops the move: it goes to a shared file first.
 *
 * Nothing is formatted or rewritten: check-moved.mjs proves it afterwards.
 */
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

type Stmt = ts.Statement;

const declaredNames = (s: Stmt): string[] => {
  if (ts.isVariableStatement(s)) return s.declarationList.declarations.flatMap((d) => (ts.isIdentifier(d.name) ? [d.name.text] : []));
  if ((ts.isFunctionDeclaration(s) || ts.isClassDeclaration(s) || ts.isInterfaceDeclaration(s) || ts.isTypeAliasDeclaration(s) || ts.isEnumDeclaration(s)) && s.name) return [s.name.text];
  return [];
};

/** Identifiers used as values or types in a node -- not property names after a dot, object keys or JSX attribute names. */
function usedNames(nodes: ts.Node[]): Set<string> {
  const out = new Set<string>();
  const visit = (n: ts.Node) => {
    if (ts.isIdentifier(n)) {
      const p = n.parent;
      const isPropName =
        (p && ts.isPropertyAccessExpression(p) && p.name === n) ||
        (p && ts.isPropertyAssignment(p) && p.name === n) ||
        (p && ts.isJsxAttribute(p) && p.name === n) ||
        (p && ts.isPropertySignature(p) && p.name === n) ||
        (p && ts.isQualifiedName(p) && p.right === n);
      if (!isPropName) out.add(n.text);
    }
    if (ts.isShorthandPropertyAssignment(n)) out.add(n.name.text);
    // <Foo.Bar /> and <Foo />: the tag name is a use.
    ts.forEachChild(n, visit);
  };
  nodes.forEach(visit);
  return out;
}

const repoint = (spec: string, fromDir: string, toDir: string) => {
  if (!spec.startsWith('.')) return spec;
  let rel = path.relative(toDir, path.resolve(fromDir, spec)).split(path.sep).join('/');
  if (!rel.startsWith('.')) rel = './' + rel;
  return rel;
};

/** An import declaration's text with only `keep` names left, or null when none is left. */
function pruneImport(imp: ts.ImportDeclaration, keep: (name: string) => boolean, spec: string, src: ts.SourceFile): string | null {
  const clause = imp.importClause;
  const quote = imp.moduleSpecifier.getText(src)[0];
  const from = `${quote}${spec}${quote}`;
  if (!clause) return null; // a side-effect import stays only in the original
  const typeOnly = clause.isTypeOnly ? 'type ' : '';
  const parts: string[] = [];
  if (clause.name && keep(clause.name.text)) parts.push(clause.name.text);
  const nb = clause.namedBindings;
  if (nb && ts.isNamespaceImport(nb)) {
    if (keep(nb.name.text)) parts.push(`* as ${nb.name.text}`);
  } else if (nb && ts.isNamedImports(nb)) {
    const named = nb.elements.filter((e) => keep(e.name.text)).map((e) => e.getText(src));
    if (named.length) parts.push(`{ ${named.join(', ')} }`);
  }
  if (!parts.length) return null;
  return `import ${typeOnly}${parts.join(', ')} from ${from};`;
}

function main() {
  const args = process.argv.slice(2);
  const di = args.indexOf('--default');
  const defaultName = di >= 0 ? args[di + 1] : undefined;
  const [fromPath, toPath, namesArg] = di >= 0 ? args.filter((_, i) => i !== di && i !== di + 1) : args;
  const names = namesArg.split(',');
  if (fs.existsSync(toPath)) throw new Error(`${toPath} exists already`);

  const text = fs.readFileSync(fromPath, 'utf8');
  const src = ts.createSourceFile(fromPath, text, ts.ScriptTarget.Latest, true, fromPath.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const stmts = [...src.statements];
  const imports = stmts.filter(ts.isImportDeclaration);
  const moving = stmts.filter((s) => declaredNames(s).some((n) => names.includes(n)));
  const found = new Set(moving.flatMap(declaredNames));
  const missing = names.filter((n) => !found.has(n));
  if (missing.length) throw new Error(`not top-level declarations of ${fromPath}: ${missing.join(', ')}`);
  const staying = stmts.filter((s) => !moving.includes(s) && !ts.isImportDeclaration(s));

  // A helper of the original the moved code needs stops the move.
  const movedUses = usedNames(moving);
  const localTop = new Map(staying.flatMap((s) => declaredNames(s).map((n) => [n, s] as const)));
  const needsLocal = [...movedUses].filter((n) => localTop.has(n) && !found.has(n));
  if (needsLocal.length) {
    console.error(`✖ the moved code uses top-level names that stay in ${fromPath}: ${needsLocal.join(', ')}`);
    console.error('  Move them to a shared file first (or name them in this move too).');
    process.exit(1);
  }

  const fromDir = path.dirname(fromPath);
  const toDir = path.dirname(toPath);

  // The new file: its imports, the moved text as it is, the export.
  const newImports = imports
    .map((imp) => pruneImport(imp, (n) => movedUses.has(n), repoint((imp.moduleSpecifier as ts.StringLiteral).text, fromDir, toDir), src))
    .filter((x): x is string => !!x);
  // A dynamic import("./x") is relative to the file it sits in: re-point it from the new folder.
  const repointDynamic = (t: string) => t.replace(/\bimport\((\s*)(['"])(\.[^'"]+)\2(\s*)\)/g, (_m, a, q, spec, b) => `import(${a}${q}${repoint(spec, path.dirname(fromPath), path.dirname(toPath))}${q}${b})`);
  const movedText = moving.map((s) => repointDynamic(text.slice(s.getFullStart(), s.getEnd()).replace(/^\n+/, ''))).join('\n');
  const isTypeDecl = (n: string) => moving.some((s) => (ts.isInterfaceDeclaration(s) || ts.isTypeAliasDeclaration(s)) && declaredNames(s).includes(n));
  // A declaration already written `export interface ...` carries its own export.
  const alreadyExported = (n: string) => moving.some((s) => declaredNames(s).includes(n)
    && (ts.canHaveModifiers(s) ? ts.getModifiers(s) : undefined)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword));
  const exportNames = names.filter((n) => n !== defaultName && !isTypeDecl(n) && !alreadyExported(n));
  const exportTypes = names.filter((n) => n !== defaultName && isTypeDecl(n) && !alreadyExported(n));
  const exportLines = [
    ...(exportTypes.length ? [`export type { ${exportTypes.join(', ')} };`] : []),
    ...(exportNames.length ? [`export { ${exportNames.join(', ')} };`] : []),
    ...(defaultName ? [`export default ${defaultName};`] : []),
  ];
  fs.mkdirSync(toDir, { recursive: true });
  const head = newImports.length ? `${newImports.join('\n')}\n\n` : '';
  fs.writeFileSync(toPath, `${head}${movedText}\n\n${exportLines.join('\n')}\n`, 'utf8');

  // The original: the moved text out, one import in, the unused imports pruned.
  let out = text;
  for (const s of [...moving].sort((a, b) => b.getFullStart() - a.getFullStart())) {
    out = out.slice(0, s.getFullStart()) + out.slice(s.getEnd());
  }
  const rest = ts.createSourceFile(fromPath, out, ts.ScriptTarget.Latest, true, fromPath.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const restUses = usedNames(rest.statements.filter((s) => !ts.isImportDeclaration(s)));
  const restImports = rest.statements.filter(ts.isImportDeclaration);
  // Rewrite imports bottom-up so the offsets stay right.
  for (const imp of [...restImports].reverse()) {
    if (!imp.importClause) continue;
    const spec = (imp.moduleSpecifier as ts.StringLiteral).text;
    // Only a name the moved code used and nothing left uses goes; an import that was
    // already unused stays as it was (not this move's business).
    const pruned = pruneImport(imp, (n) => restUses.has(n) || !movedUses.has(n), spec, rest);
    const original = out.slice(imp.getStart(rest), imp.getEnd());
    if (pruned === null) {
      out = out.slice(0, imp.getFullStart()) + out.slice(imp.getEnd());
    } else if (pruned.replace(/\s+/g, ' ') !== original.replace(/\s+/g, ' ')) {
      // Only when a name went: an untouched import stays byte for byte.
      const clause = imp.importClause;
      const nb = clause.namedBindings;
      const names = [
        ...(clause.name ? [clause.name.text] : []),
        ...(nb && ts.isNamespaceImport(nb) ? [nb.name.text] : []),
        ...(nb && ts.isNamedImports(nb) ? nb.elements.map((e) => e.name.text) : []),
      ];
      if (names.some((n) => !restUses.has(n) && movedUses.has(n))) out = out.slice(0, imp.getStart(rest)) + pruned + out.slice(imp.getEnd());
    }
  }
  const usedHere = names.filter((n) => restUses.has(n));
  if (usedHere.length) {
    let rel = path.relative(fromDir, toPath).split(path.sep).join('/').replace(/\.(tsx?|jsx?)$/, '');
    if (!rel.startsWith('.')) rel = './' + rel;
    const named = usedHere.filter((n) => n !== defaultName);
    const parts = [...(defaultName && usedHere.includes(defaultName) ? [defaultName] : []), ...(named.length ? [`{ ${named.join(', ')} }`] : [])];
    const line = `import ${parts.join(', ')} from '${rel}';`;
    const last = ts.createSourceFile(fromPath, out, ts.ScriptTarget.Latest, true, fromPath.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
      .statements.filter(ts.isImportDeclaration).pop();
    const at = last ? last.getEnd() : 0;
    out = out.slice(0, at) + `\n${line}` + out.slice(at);
  }
  fs.writeFileSync(fromPath, out, 'utf8');
  console.log(`moved ${names.join(', ')} -> ${toPath} (${movedText.split('\n').length} lines)`);
}

main();
