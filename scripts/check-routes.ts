/**
 * The route table of server.ts, in the order Express tries it
 * (seen-split-large-files-task.md, phase 0). Splitting server.ts must leave
 * this list exactly as it was: same methods, paths, middleware and order.
 *
 *   npx tsx scripts/check-routes.ts           -> prints the list
 *   npx tsx scripts/check-routes.ts --write   -> rewrites docs/refactor/routes-baseline.txt
 *
 * A route added on purpose updates the baseline in the same commit.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const BASELINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'docs', 'refactor', 'routes-baseline.txt');

type Layer = {
  name?: string;
  regexp?: RegExp & { fast_slash?: boolean; fast_star?: boolean };
  route?: { path: string | RegExp; methods: Record<string, boolean>; stack: Layer[] };
  handle?: { stack?: Layer[]; name?: string };
};

const fnName = (l: Layer) => l.name && l.name !== '<anonymous>' ? l.name : 'anonymous';
const mountOf = (l: Layer) => {
  const r = l.regexp;
  if (!r) return '';
  if (r.fast_slash) return '/';
  if (r.fast_star) return '*';
  return r.source;
};

export function listRoutes(app: { _router?: { stack: Layer[] } }): string[] {
  const out: string[] = [];
  const walk = (stack: Layer[], prefix: string) => {
    for (const l of stack) {
      if (l.route) {
        const methods = Object.keys(l.route.methods).filter((m) => l.route!.methods[m]).map((m) => m.toUpperCase()).join(',');
        out.push(`${prefix}${methods} ${String(l.route.path)} [${l.route.stack.map(fnName).join(' > ')}]`);
      } else if (l.name === 'router' && l.handle?.stack) {
        out.push(`${prefix}USE ${mountOf(l)} router`);
        walk(l.handle.stack, prefix + '  ');
      } else {
        out.push(`${prefix}USE ${mountOf(l)} ${fnName(l)}`);
      }
    }
  };
  walk(app._router?.stack ?? [], '');
  return out;
}

/** server.ts's app, loaded the way Vercel loads it: no listening server. */
export async function loadServerApp() {
  process.env.VERCEL = '1';
  const mod = await import(pathToFileURL(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'server.ts')).href);
  return mod.default;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const lines = listRoutes(await loadServerApp());
  if (process.argv.includes('--write')) {
    fs.writeFileSync(BASELINE, lines.join('\n') + '\n', 'utf8');
    console.log(`wrote ${lines.length} lines to ${path.relative(process.cwd(), BASELINE)}`);
  } else {
    console.log(lines.join('\n'));
  }
  process.exit(0);
}
