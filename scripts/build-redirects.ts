/**
 * Writes vercel.json's "redirects" from the old addresses table
 * (scripts/site/redirects.ts, seen-english-urls-task.md, phase 2): the list
 * is never written by hand.
 *
 *   npm run redirects            -> rewrites vercel.json after an address changed
 *   npm run redirects -- --check -> exits 1 when vercel.json is not what the table gives
 *
 * Vercel reads vercel.json before the build starts, so the list is kept in the
 * repository; scripts/site/redirects.test.ts runs the same check on every push.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { loadRedirectTable, vercelRedirects, type VercelRedirect } from './site/redirects';

export const VERCEL_FILE = 'vercel.json';

/** vercel.json's text with the redirects put in, after "crons" where they were first written; the rest is left as it is. */
export function withRedirects(vercelJson: string, redirects: VercelRedirect[]): string {
  const config = JSON.parse(vercelJson) as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  let placed = false;
  for (const [key, value] of Object.entries(config)) {
    if (key === 'redirects') { out.redirects = redirects; placed = true; continue; }
    if (key === 'rewrites' && !placed) { out.redirects = redirects; placed = true; }
    out[key] = value;
  }
  if (!placed) out.redirects = redirects;
  return `${JSON.stringify(out, null, 2)}\n`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const now = readFileSync(VERCEL_FILE, 'utf8');
  const redirects = vercelRedirects(loadRedirectTable());
  const next = withRedirects(now, redirects);
  if (process.argv.includes('--check')) {
    if (next.replace(/\r\n/g, '\n') !== now.replace(/\r\n/g, '\n')) {
      console.error('[redirects] vercel.json is not what content/url-map.json and the articles give: run "npm run redirects"');
      process.exit(1);
    }
    console.log(`[redirects] vercel.json holds the ${redirects.length} redirects`);
  } else {
    writeFileSync(VERCEL_FILE, next);
    console.log(`[redirects] wrote ${redirects.length} redirects to vercel.json`);
  }
}
