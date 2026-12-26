/**
 * The site's old Arabic addresses and where each one leads now
 * (seen-english-urls-task.md, phase 2). The pages and the articles took English
 * addresses; every address they had before answers 301 to the new one, in one
 * step, for good: search engines and shared links still hold the old ones.
 *
 * Two sources, both read here and nowhere written by hand twice:
 *  - content/url-map.json: one row for each page and article, old -> new;
 *  - "old_slugs" in an article's head: the addresses that article had.
 *
 * From them:
 *  - vercel.json's "redirects" (scripts/build-redirects.ts writes them, and
 *    redirects.test.ts fails when the file is not what the sources give: Vercel
 *    reads vercel.json before the build runs, so the build cannot write it);
 *  - dist/redirects.json, the same table for the local server
 *    (src/server/oldAddresses.ts), written by scripts/build-site-pages.ts.
 */
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { parseArticleFrontmatter } from '../blog/frontmatter';
import { SITE_PAGES } from './clusterLinks';

export interface UrlMapRow { old: string; new: string }
export interface VercelRedirect { source: string; destination: string; statusCode: 301 }
/** old address (as text, no slash at its end) -> new address. */
export type RedirectTable = Map<string, string>;

export const URL_MAP_FILE = 'content/url-map.json';
/** A new address: small English letters, digits and dashes; or home, or the blog, for a page that is gone (seen-clothing-direction-task.md). */
const NEW_ADDRESS = /^(?:(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)+|\/|\/blog\/)$/;
/** The last part of an old address: letters, digits and dashes only, so it is safe inside a pattern. */
const OLD_PART = /^[\p{L}\p{M}\p{N}_-]+$/u;

const SPELLINGS: ((address: string) => string)[] = [
  // «الاسعار» for «الأسعار»
  (a) => a.replace(/[أإآ]/g, 'ا'),
  // «جده» for «جدة»
  (a) => a.replace(/ة/g, 'ه'),
  // «أسعار» for «الأسعار»
  (a) => a.split('/').map((part) => part.split('-').map((word) => (word.length > 3 && word.startsWith('ال') ? word.slice(2) : word)).join('-')).join('/'),
];

/** The other ways a page's address is typed by hand: with no hamza, with «ه» for «ة», with no «ال», and any of them together. */
export function otherSpellings(address: string): string[] {
  const out = new Set<string>();
  for (let mask = 1; mask < 1 << SPELLINGS.length; mask++) {
    let spelled = address;
    SPELLINGS.forEach((rule, i) => { if (mask & (1 << i)) spelled = rule(spelled); });
    if (spelled !== address) out.add(spelled);
  }
  return [...out];
}

/**
 * Every old address with its new one. An old address that would lead to two
 * places, to another old address (two steps), or to anything but an English
 * address stops the build.
 */
export function redirectTable(map: readonly UrlMapRow[], articles: readonly { slug: string; oldSlugs?: readonly string[] }[]): RedirectTable {
  const table: RedirectTable = new Map();
  const put = (old: string, to: string, spelling = false) => {
    const key = old.normalize('NFC');
    const had = table.get(key);
    if (had === undefined) table.set(key, to);
    // A spelling that is another page's own old address stays that page's.
    else if (had !== to && !spelling) throw new Error(`${old} leads to two addresses: ${had} and ${to}`);
  };
  for (const row of map) put(row.old, row.new);
  for (const article of articles) for (const old of article.oldSlugs ?? []) put(`/blog/${old}`, `/blog/${article.slug}`);
  // The other spellings are for the site's pages only (phase 2, item 2).
  for (const row of map) if (!row.old.startsWith('/blog/')) for (const spelled of otherSpellings(row.old)) put(spelled, row.new, true);

  for (const [old, to] of table) {
    if (!NEW_ADDRESS.test(to)) throw new Error(`${old} leads to ${to}, which is not an English address`);
    if (table.has(to)) throw new Error(`${old} leads to ${to}, which is an old address itself: two steps`);
    if (!old.startsWith('/') || !OLD_PART.test(old.slice(old.lastIndexOf('/') + 1)) || !/^(?:\/blog(?:\/category)?)?$/.test(old.slice(0, old.lastIndexOf('/')))) {
      throw new Error(`${old} is not an address this table can turn`);
    }
  }
  return table;
}

const lowerHex = (encoded: string) => encoded.replace(/%[0-9A-F]{2}/g, (hex) => hex.toLowerCase());

/** One part of an address in every form a request brings it: as text, and as %D8%A7 or %d8%a7; composed and decomposed. */
export function writtenForms(part: string): string[] {
  const out = new Set<string>();
  for (const text of [part.normalize('NFC'), part.normalize('NFD')]) {
    out.add(text);
    out.add(encodeURIComponent(text));
    out.add(lowerHex(encodeURIComponent(text)));
  }
  return [...out];
}

/**
 * vercel.json's redirects: one for each old address, matching it as text and
 * encoded, with a slash at its end and without. 301, not Vercel's 308 for
 * "permanent": 301 is what the task asks and what every crawler knows. The
 * query string is carried by Vercel itself.
 */
export function vercelRedirects(table: RedirectTable): VercelRedirect[] {
  return [...table].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([old, to]) => {
    const cut = old.lastIndexOf('/');
    return { source: `${old.slice(0, cut)}/(${writtenForms(old.slice(cut + 1)).join('|')})(/?)`, destination: to, statusCode: 301 as const };
  });
}

/** The head of every article file, the ones not published yet too: their addresses are taken already. */
export function articleAddresses(blogDir: string): { slug: string; oldSlugs: string[]; related: string[] }[] {
  return readdirSync(blogDir).filter((f) => f.endsWith('.md') && f.toLowerCase() !== 'readme.md').sort().map((file) => {
    const { frontmatter } = parseArticleFrontmatter(file, readFileSync(path.join(blogDir, file), 'utf8'));
    return { slug: file.replace(/\.md$/, ''), oldSlugs: frontmatter.oldSlugs ?? [], related: frontmatter.related };
  });
}

export const readUrlMap = (root = '.'): UrlMapRow[] => JSON.parse(readFileSync(path.join(root, URL_MAP_FILE), 'utf8')) as UrlMapRow[];

/** The table from the repository's own files. An old address that is a page or an article today stops the build. */
export function loadRedirectTable(root = '.'): RedirectTable {
  const articles = articleAddresses(path.join(root, 'content/blog'));
  const table = redirectTable(readUrlMap(root), articles);
  const live = new Set<string>([...Object.values(SITE_PAGES).map((p) => p.path), ...articles.map((a) => `/blog/${a.slug}`)]);
  for (const old of table.keys()) if (live.has(old)) throw new Error(`${old} is an old address and a page of today at once`);
  return table;
}
