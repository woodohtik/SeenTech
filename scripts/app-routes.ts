/**
 * The app's addresses, read from src/App.tsx itself (seen-seo-geo-final-gaps-task.md,
 * phase 0 item 2): every <Route path="..."> with the routes nested under it, and the
 * first part of each -- the list vercel.json and the local server hand to the app
 * (src/server/appRoutes.ts). Any other address is a real 404.
 *
 *   npx tsx scripts/app-routes.ts            -> prints the first parts, one a line
 *   npx tsx scripts/app-routes.ts --paths    -> prints every full path
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

export const APP_FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'App.tsx');

const join = (prefix: string, route: string) => `${prefix}/${route}`.replace(/\/+/g, '/').replace(/(.)\/$/, '$1');

/** Every route of the file, each with the path of the routes it is nested in. */
export function appRoutePaths(source: string): string[] {
  const file = ts.createSourceFile('App.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const out = new Set<string>();
  const pathOf = (el: ts.JsxOpeningLikeElement): string | null => {
    if (el.tagName.getText(file) !== 'Route') return null;
    for (const a of el.attributes.properties) {
      if (ts.isJsxAttribute(a) && a.name.getText(file) === 'path' && a.initializer && ts.isStringLiteral(a.initializer)) return a.initializer.text;
    }
    return null;
  };
  const walk = (node: ts.Node, prefix: string) => {
    let inside = prefix;
    const opening = ts.isJsxElement(node) ? node.openingElement : ts.isJsxSelfClosingElement(node) ? node : null;
    const route = opening ? pathOf(opening) : null;
    if (route !== null) {
      const full = join(prefix, route);
      out.add(full);
      // The routes written inside this one's element live under it: "/admin/*" holds "/dashboard".
      inside = full.replace(/\/\*$/, '') || '/';
      if (inside === '/') inside = '';
    }
    ts.forEachChild(node, (child) => walk(child, inside));
  };
  walk(file, '');
  return [...out].sort();
}

/** The first part of each path: what the server looks at. "/" and "*" have none. */
export function firstParts(paths: readonly string[]): string[] {
  const parts = new Set<string>();
  for (const p of paths) {
    const first = p.split('/').filter(Boolean)[0];
    if (!first || first === '*') continue;
    if (first.startsWith(':')) throw new Error(`a route that starts with a parameter (${p}) would take every address`);
    parts.add(first);
  }
  return [...parts].sort();
}

export const appRouteParts = (): string[] => firstParts(appRoutePaths(fs.readFileSync(APP_FILE, 'utf8')));

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const paths = appRoutePaths(fs.readFileSync(APP_FILE, 'utf8'));
  console.log((process.argv.includes('--paths') ? paths : firstParts(paths)).join('\n'));
}
