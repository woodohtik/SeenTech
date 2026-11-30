/**
 * Moves a piece of JSX out of a large component into a view component of its
 * own, with every value it reads passed as a typed prop
 * (seen-split-large-files-task.md, wave C).
 *
 *   npx tsx scripts/refactor/extract-jsx.ts <file> <firstLine> <ComponentName> <to.tsx>
 *
 * <firstLine> is where the JSX element (or fragment) starts. The element is
 * cut out untouched and becomes the body of `export default function
 * <ComponentName>(props)` in <to.tsx>; where it was, the file gets
 * `<ComponentName a={a} b={b} ... />` -- same place in the tree, same
 * condition around it.
 *
 * The props are the names the JSX reads that the enclosing component declares
 * (state, setters, handlers, computed values, t ...): same names, nothing
 * renamed, types read from the TypeScript checker. Names it imports are
 * imported by the new file itself. No useState moves, no Context is added.
 *
 * It stops, and changes nothing, when the JSX uses a top-level name of the
 * file (a helper or constant: move it to a shared file first), a name React
 * reserves (key, ref, children), or a type it cannot name from the new file.
 */
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..', '..');

function program(file: string) {
  const configPath = ts.findConfigFile(ROOT, ts.sys.fileExists, 'tsconfig.json')!;
  const cfg = ts.parseJsonConfigFileContent(ts.readConfigFile(configPath, ts.sys.readFile).config, ts.sys, ROOT);
  return ts.createProgram({ rootNames: [path.resolve(file)], options: { ...cfg.options, noEmit: true } });
}

const isJsx = (n: ts.Node): n is ts.JsxElement | ts.JsxFragment | ts.JsxSelfClosingElement =>
  ts.isJsxElement(n) || ts.isJsxFragment(n) || ts.isJsxSelfClosingElement(n);

function main() {
  const [file, lineArg, name, toPath] = process.argv.slice(2);
  const first = Number(lineArg);
  if (fs.existsSync(toPath)) throw new Error(`${toPath} exists already`);
  const prog = program(file);
  const checker = prog.getTypeChecker();
  const src = prog.getSourceFile(path.resolve(file))!;
  const text = src.getFullText();
  const lineOf = (pos: number) => src.getLineAndCharacterOfPosition(pos).line + 1;

  // The outermost JSX node that starts on <firstLine>.
  let target: ts.JsxElement | ts.JsxFragment | ts.JsxSelfClosingElement | undefined;
  const find = (n: ts.Node) => {
    if (target) return;
    if (isJsx(n) && lineOf(n.getStart(src)) === first) { target = n; return; }
    ts.forEachChild(n, find);
  };
  find(src);
  if (!target) throw new Error(`no JSX element starts on line ${first}`);
  const node = target;

  // The function component around it.
  let fn: ts.Node | undefined = node.parent;
  while (fn && !(ts.isFunctionDeclaration(fn) || ts.isArrowFunction(fn) || ts.isFunctionExpression(fn)) ) fn = fn.parent;
  // The outermost function that is a direct top-level declaration (the component itself).
  let comp: ts.Node | undefined = fn;
  for (let p: ts.Node | undefined = fn; p; p = p.parent) if (ts.isFunctionDeclaration(p) || ts.isArrowFunction(p) || ts.isFunctionExpression(p)) comp = p;
  if (!comp) throw new Error('the JSX is not inside a function component');

  const inside = (decl: ts.Node, outer: ts.Node) => decl.getStart(src) >= outer.getStart(src) && decl.getEnd() <= outer.getEnd();
  const props = new Map<string, ts.Symbol>();
  // Where each prop is first read: its type there is the narrowed one (inside
  // `{x && (...)}` x is not null), which is what the JSX relies on.
  const firstUse = new Map<string, ts.Identifier>();
  const importsUsed = new Set<string>();
  const problems: string[] = [];

  const visit = (n: ts.Node) => {
    if (ts.isIdentifier(n)) {
      const p = n.parent;
      const isPropName =
        (ts.isPropertyAccessExpression(p) && p.name === n) || (ts.isPropertyAssignment(p) && p.name === n) ||
        (ts.isJsxAttribute(p) && p.name === n) || (ts.isQualifiedName(p) && p.right === n) ||
        (ts.isBindingElement(p) && p.propertyName === n);
      if (!isPropName) {
        let sym = checker.getSymbolAtLocation(n);
        if (ts.isShorthandPropertyAssignment(p)) sym = checker.getShorthandAssignmentValueSymbol(p) ?? sym;
        const decl = sym?.declarations?.[0];
        if (sym && decl && decl.getSourceFile() === src) {
          if (ts.isImportSpecifier(decl) || ts.isImportClause(decl) || ts.isNamespaceImport(decl)) importsUsed.add(n.text);
          else if (inside(decl, node)) { /* declared inside the moved JSX */ }
          else if (inside(decl, comp!)) {
            if (sym.flags & ts.SymbolFlags.Value) { props.set(n.text, sym); if (!firstUse.has(n.text)) firstUse.set(n.text, n); }
          } else if (sym.flags & ts.SymbolFlags.Value) problems.push(`top-level name ${n.text} (line ${lineOf(decl.getStart(src))}): move it to a shared file first`);
          else if (sym.flags & ts.SymbolFlags.Type && !inside(decl, comp!)) problems.push(`top-level type ${n.text}: export it or move it to a shared file first`);
        }
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(node);
  for (const k of ['key', 'ref', 'children']) if (props.has(k)) problems.push(`a prop would be named ${k}, which React reserves`);

  // The props' types, as the checker sees them where the JSX was.
  const toDir = path.dirname(path.resolve(toPath));
  const typeImports = new Map<string, Set<string>>();
  const relFrom = (abs: string) => {
    let rel = path.relative(toDir, abs).split(path.sep).join('/').replace(/\.(d\.)?tsx?$/, '').replace(/\/index$/, '');
    if (!rel.startsWith('.')) rel = './' + rel;
    return rel;
  };
  // A type of the file itself (an interface or alias at its top level, not exported) cannot be named from the new file.
  const localTypes = src.statements.flatMap((s) =>
    (ts.isInterfaceDeclaration(s) || ts.isTypeAliasDeclaration(s) || ts.isEnumDeclaration(s)) && !s.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword) ? [s.name.text] : []);
  const typeText = (sym: ts.Symbol, use?: ts.Identifier) => {
    const t = use ? checker.getTypeAtLocation(use) : checker.getTypeOfSymbolAtLocation(sym, node);
    let s = checker.typeToString(t, undefined, ts.TypeFormatFlags.NoTruncation | ts.TypeFormatFlags.UseFullyQualifiedType | ts.TypeFormatFlags.WriteArrowStyleSignature);
    // import("<path>").Name -> Name, with `import type { Name }` from its module.
    s = s.replace(/import\("([^"]+)"\)\.([A-Za-z_$][\w$]*)/g, (_m, mod: string, nm: string) => {
      // A type from a package is imported by the package's name (its types are
      // re-exported from the root): .../node_modules/i18next/typescript/t -> 'i18next'.
      const pkg = /node_modules\/(?:@types\/)?((?:@[^/]+\/)?[^/]+)/.exec(mod);
      const spec = pkg ? pkg[1] : mod.startsWith('/') || /^\w:/.test(mod) ? relFrom(mod) : mod;
      if (!typeImports.has(spec)) typeImports.set(spec, new Set());
      typeImports.get(spec)!.add(nm);
      return nm;
    });
    if (/\bimport\(/.test(s)) problems.push(`the type of ${sym.name} names a module it cannot import: ${s.slice(0, 120)}`);
    for (const lt of localTypes) if (new RegExp(`\\b${lt}\\b`).test(s)) problems.push(`the type of ${sym.name} uses ${lt}, a type at the top of the file: move it to a shared file first`);
    return s;
  };
  const propTypes = [...props.entries()].map(([k, sym]) => [k, typeText(sym, firstUse.get(k))] as const);
  if (problems.length) {
    for (const p of [...new Set(problems)]) console.error(`✖ ${p}`);
    process.exit(1);
  }

  // The new file.
  const fromDir = path.dirname(path.resolve(file));
  const repoint = (spec: string) => {
    if (!spec.startsWith('.')) return spec;
    let rel = path.relative(toDir, path.resolve(fromDir, spec)).split(path.sep).join('/');
    if (!rel.startsWith('.')) rel = './' + rel;
    return rel;
  };
  const valueImports: string[] = [];
  for (const imp of src.statements.filter(ts.isImportDeclaration)) {
    const c = imp.importClause;
    if (!c) continue;
    const spec = repoint((imp.moduleSpecifier as ts.StringLiteral).text);
    const q = imp.moduleSpecifier.getText(src)[0];
    const parts: string[] = [];
    if (c.name && importsUsed.has(c.name.text)) parts.push(c.name.text);
    const nb = c.namedBindings;
    if (nb && ts.isNamespaceImport(nb) && importsUsed.has(nb.name.text)) parts.push(`* as ${nb.name.text}`);
    if (nb && ts.isNamedImports(nb)) {
      const named = nb.elements.filter((e) => importsUsed.has(e.name.text)).map((e) => e.getText(src));
      if (named.length) parts.push(`{ ${named.join(', ')} }`);
    }
    if (parts.length) valueImports.push(`import ${c.isTypeOnly ? 'type ' : ''}${parts.join(', ')} from ${q}${spec}${q};`);
  }
  const already = new Set(valueImports.join(' ').match(/\b\w+\b/g));
  const typeImportLines = [...typeImports.entries()]
    .map(([spec, names]) => [spec, [...names].filter((n) => !already.has(n))] as const)
    .filter(([, names]) => names.length)
    .map(([spec, names]) => `import type { ${names.sort().join(', ')} } from '${spec}';`);

  // A dynamic import('./x') is relative to the file it sits in: re-point it from the new folder.
  const jsx = text.slice(node.getStart(src), node.getEnd())
    .replace(/\bimport\((\s*)(['"])(\.[^'"]+)\2(\s*)\)/g, (_m, a, q, spec, b) => `import(${a}${q}${repoint(spec)}${q}${b})`);
  // Re-indent the JSX to sit under `return (`: its first line has no indent in the slice.
  const startCol = src.getLineAndCharacterOfPosition(node.getStart(src)).character;
  const body = jsx.split('\n').map((l, i) => (i === 0 ? '    ' + l : '    ' + l.slice(Math.min(startCol, l.length - l.trimStart().length)))).join('\n');
  const propsName = `${name}Props`;
  const iface = propTypes.length
    ? `interface ${propsName} {\n${propTypes.map(([k, t]) => `  ${k}: ${t};`).join('\n')}\n}\n\n`
    : '';
  const sig = propTypes.length ? `{ ${propTypes.map(([k]) => k).join(', ')} }: ${propsName}` : '';
  const header = `/** seen-split-large-files-task.md, wave C: moved as it was from ${path.relative(ROOT, path.resolve(file)).split(path.sep).join('/')}. */`;
  const out = `${[...valueImports, ...typeImportLines].join('\n')}\n\n${header}\n${iface}export default function ${name}(${sig}) {\n  return (\n${body}\n  );\n}\n`;
  fs.mkdirSync(toDir, { recursive: true });
  fs.writeFileSync(toPath, out, 'utf8');

  // The original: the JSX becomes the component, the imports only it used go, one import comes.
  const indent = ' '.repeat(startCol);
  const call = propTypes.length
    ? `<${name}\n${propTypes.map(([k]) => `${indent}  ${k}={${k}}`).join('\n')}\n${indent}/>`
    : `<${name} />`;
  let res = text.slice(0, node.getStart(src)) + call + text.slice(node.getEnd());
  const rest = ts.createSourceFile(file, res, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const restUses = new Set<string>();
  const collect = (n: ts.Node) => {
    if (ts.isIdentifier(n) && !(ts.isImportSpecifier(n.parent) || ts.isImportClause(n.parent) || ts.isNamespaceImport(n.parent))) restUses.add(n.text);
    ts.forEachChild(n, collect);
  };
  rest.statements.filter((s) => !ts.isImportDeclaration(s)).forEach(collect);
  for (const imp of [...rest.statements.filter(ts.isImportDeclaration)].reverse()) {
    const c = imp.importClause;
    if (!c) continue;
    const nb = c.namedBindings;
    const names = [...(c.name ? [c.name.text] : []), ...(nb && ts.isNamespaceImport(nb) ? [nb.name.text] : []), ...(nb && ts.isNamedImports(nb) ? nb.elements.map((e) => e.name.text) : [])];
    const goes = names.filter((n) => importsUsed.has(n) && !restUses.has(n));
    if (!goes.length) continue;
    const q = imp.moduleSpecifier.getText(rest);
    const parts: string[] = [];
    if (c.name && !goes.includes(c.name.text)) parts.push(c.name.text);
    if (nb && ts.isNamespaceImport(nb) && !goes.includes(nb.name.text)) parts.push(`* as ${nb.name.text}`);
    if (nb && ts.isNamedImports(nb)) {
      const keep = nb.elements.filter((e) => !goes.includes(e.name.text)).map((e) => e.getText(rest));
      if (keep.length) parts.push(`{ ${keep.join(', ')} }`);
    }
    res = parts.length
      ? res.slice(0, imp.getStart(rest)) + `import ${c.isTypeOnly ? 'type ' : ''}${parts.join(', ')} from ${q};` + res.slice(imp.getEnd())
      : imp.getFullStart() === 0
        ? res.slice(imp.getStart(rest)).slice(imp.getEnd() - imp.getStart(rest)).replace(/^\r?\n/, '')
        : res.slice(0, imp.getFullStart()) + res.slice(imp.getEnd());
  }
  let rel = path.relative(fromDir, path.resolve(toPath)).split(path.sep).join('/').replace(/\.tsx$/, '');
  if (!rel.startsWith('.')) rel = './' + rel;
  const after = ts.createSourceFile(file, res, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const lastImp = after.statements.filter(ts.isImportDeclaration).pop();
  const at = lastImp ? lastImp.getEnd() : 0;
  res = res.slice(0, at) + `\nimport ${name} from '${rel}';` + res.slice(at);
  fs.writeFileSync(file, res, 'utf8');
  console.log(`${name}: ${jsx.split('\n').length} lines -> ${toPath}; props: ${propTypes.map(([k]) => k).join(', ') || '(none)'}`);
}

main();
