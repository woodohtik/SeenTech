/**
 * Is the text in the raw HTML, with no JavaScript run? (seen-seo-home-landing-
 * pages-task.md, phase 5.) Checks the blog's index, "/" and the site's pages:
 * each answers, has exactly one H1, its canonical address, and structured data
 * that parses (on "/": Organization, SoftwareApplication and FAQPage).
 *
 *   npx tsx scripts/verify-blog-ssr.ts                               the build in dist/
 *   npx tsx scripts/verify-blog-ssr.ts --host staging.seentech.io    a live site (each must answer 200)
 *
 * Exits 1, saying which page and why, on any problem.
 */
import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { SITE_ORIGIN } from './blog/siteOrigin';
import { SITE_PAGES } from './site/clusterLinks';

export function assertStaticContentPresent(filePath: string, expectedSubstrings: string[]): void {
  if (!existsSync(filePath)) {
    throw new Error(`missing: ${filePath}`);
  }
  const raw = readFileSync(filePath, 'utf8');
  for (const s of expectedSubstrings) {
    if (!raw.includes(s)) {
      throw new Error(`${filePath} is missing expected text: "${s}"`);
    }
  }
}

/** What «الأسعار» and «عن سين» carry besides (seen-aeo-ai-search-task.md, phase 2). */
const EXTRA_DATA: Record<string, string[]> = { [SITE_PAGES.pricing.path]: ['SoftwareApplication'], [SITE_PAGES.about.path]: ['Organization'] };

/** What is wrong with a page's raw HTML; empty when nothing is. */
export function sitePageProblems(html: string, path: string): string[] {
  const problems: string[] = [];
  const h1 = html.match(/<h1[\s>][\s\S]*?<\/h1>/g) ?? [];
  if (h1.length !== 1) problems.push(`${h1.length} H1 (one expected)`);
  else if (!h1[0].replace(/<[^>]+>/g, '').trim()) problems.push('the H1 is empty');
  const canonical = html.match(/<link rel="canonical" href="([^"]*)"/)?.[1];
  const expected = `${SITE_ORIGIN}${path}`;
  if (!canonical) problems.push('no canonical');
  else if (decodeURI(canonical) !== expected) problems.push(`canonical is ${canonical}, not ${expected}`);
  const types: string[] = [];
  for (const [, json] of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try { types.push(String((JSON.parse(json) as { '@type'?: string })['@type'])); } catch { problems.push('structured data that does not parse'); }
  }
  const wanted = path === '/' ? ['Organization', 'SoftwareApplication', 'FAQPage'] : ['BreadcrumbList', 'FAQPage', ...(EXTRA_DATA[path] ?? [])];
  for (const type of wanted) if (!types.includes(type)) problems.push(`no ${type} structured data`);
  return problems;
}

async function pageHtml(path: string, host: string | null): Promise<string> {
  if (host) {
    const res = await fetch(`https://${host}${encodeURI(path)}`, { cache: 'no-store', redirect: 'manual' });
    if (res.status !== 200) throw new Error(`answers ${res.status}, not 200`);
    return res.text();
  }
  const file = path === '/' ? 'dist/index.html' : `dist${path}/index.html`;
  if (!existsSync(file)) throw new Error(`missing: ${file}`);
  return readFileSync(file, 'utf8');
}

async function main(): Promise<void> {
  const i = process.argv.indexOf('--host');
  const host = i > 0 ? process.argv[i + 1] : null;
  const problems: string[] = [];
  if (!host) assertStaticContentPresent('dist/blog/index.html', ['المدونة']);
  for (const page of Object.values(SITE_PAGES)) {
    try {
      for (const p of sitePageProblems(await pageHtml(page.path, host), page.path)) problems.push(`${page.path}: ${p}`);
    } catch (err) {
      problems.push(`${page.path}: ${(err as Error).message}`);
    }
  }
  if (problems.length) {
    console.error(`[verify-blog-ssr] ${problems.length} problem(s) on ${host ?? 'dist/'}:\n  ${problems.join('\n  ')}`);
    process.exit(1);
  }
  console.log(`[verify-blog-ssr] OK on ${host ?? 'dist/'}: the blog, "/" and the ${Object.keys(SITE_PAGES).length - 1} pages have their text, one H1, canonical and structured data in the raw HTML.`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) void main();
