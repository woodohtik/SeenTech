/**
 * When each of the site's pages last changed, for sitemap.xml's <lastmod>
 * (seen-seo-geo-final-gaps-task.md, phase 2 item 2): the date of the last
 * commit on its file in content/pages/.
 *
 * The date is not asked of git while building: Vercel and CI build from a
 * shallow copy of the repository, where a file's last commit is not there to
 * ask. It is written down instead, in content/pages/lastmod.json, beside a
 * fingerprint of the file it was taken for. pageDates.test.ts fails when a
 * page's text no longer matches its fingerprint, so a page cannot change and
 * keep its old date.
 *
 *   npx tsx scripts/site/pageDates.ts --write   -> after changing a page
 *
 * A page that is committed gets its last commit's date; one still being
 * changed gets today's, the day it will be committed.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE_PAGES, type SitePageKey } from './clusterLinks';

export const PAGE_DATES_FILE = 'lastmod.json';
export interface PageDate { sha256: string; lastmod: string }
export type PageDates = Record<string, PageDate>;

/** The content file of a page: home.md, or its address. */
export const pageFile = (key: SitePageKey): string => (SITE_PAGES[key].path === '/' ? 'home.md' : `${SITE_PAGES[key].path.slice(1)}.md`);

/** The file's fingerprint; line ends do not count (a Windows copy is the same page). */
export const pageFingerprint = (pagesDir: string, file: string): string =>
  createHash('sha256').update(readFileSync(path.join(pagesDir, file), 'utf8').replace(/\r\n/g, '\n')).digest('hex');

export function readPageDates(pagesDir: string): PageDates {
  const file = path.join(pagesDir, PAGE_DATES_FILE);
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) as PageDates : {};
}

/** A page's address -> its date, for the sitemap. A page with no date written down gets none. */
export function pageLastmods(pagesDir: string): Record<string, string> {
  const dates = readPageDates(pagesDir);
  const out: Record<string, string> = {};
  for (const key of Object.keys(SITE_PAGES) as SitePageKey[]) {
    const date = dates[pageFile(key)]?.lastmod;
    if (date) out[SITE_PAGES[key].path] = date;
  }
  return out;
}

const today = () => new Date().toISOString().slice(0, 10);

/** The last commit's date on the file; today's when it is new or has changes not committed yet. */
function committedDate(pagesDir: string, file: string): string {
  const target = path.join(pagesDir, file);
  try {
    const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8' }).trim();
    if (git('status', '--porcelain', '--', target) !== '') return today();
    return git('log', '-1', '--format=%cs', '--', target) || today();
  } catch {
    return today();
  }
}

/** The dates to write: a page whose text is as written down keeps its date; a changed or new one gets a new one. */
export function refreshedPageDates(pagesDir: string, dateOf: (file: string) => string = (file) => committedDate(pagesDir, file)): PageDates {
  const known = readPageDates(pagesDir);
  const out: PageDates = {};
  for (const key of Object.keys(SITE_PAGES) as SitePageKey[]) {
    const file = pageFile(key);
    const sha256 = pageFingerprint(pagesDir, file);
    out[file] = known[file]?.sha256 === sha256 ? known[file] : { sha256, lastmod: dateOf(file) };
  }
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const pagesDir = 'content/pages';
  if (!process.argv.includes('--write')) {
    console.log(JSON.stringify(pageLastmods(pagesDir), null, 2));
  } else {
    const dates = refreshedPageDates(pagesDir);
    writeFileSync(path.join(pagesDir, PAGE_DATES_FILE), `${JSON.stringify(dates, null, 2)}\n`);
    console.log(`[page-dates] wrote ${Object.keys(dates).length} dates to ${path.join(pagesDir, PAGE_DATES_FILE)}`);
  }
}
