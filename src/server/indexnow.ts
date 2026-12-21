import { INDEXNOW_HOST, INDEXNOW_KEY, INDEXNOW_KEY_LOCATION } from '../shared/indexnow';

/**
 * IndexNow's pure parts (seen-indexnow-task.md): read the live sitemap, keep what was last
 * sent, and send only the new and the changed. The route is routes/indexnowRoute.ts.
 */
export interface SitemapLink { url: string; lastmod: string | null }
/** What was sent and taken: each link with the lastmod it had then. */
export type SentMap = Record<string, string | null>;

export const INDEXNOW_ENDPOINT = 'https://api.indexnow.org/indexnow';
/** IndexNow takes at most 10,000 links in one request. */
export const INDEXNOW_BATCH = 10_000;

const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'" };
const text = (s: string) => s.trim().replace(/&(amp|lt|gt|quot|apos);/g, (m) => ENTITIES[m]);

/** Every <url> of a sitemap: its <loc>, and its <lastmod> or null. */
export function parseSitemap(xml: string): SitemapLink[] {
  const links: SitemapLink[] = [];
  for (const [, body] of xml.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
    const loc = body.match(/<loc>([\s\S]*?)<\/loc>/)?.[1];
    if (!loc) continue;
    const lastmod = body.match(/<lastmod>([\s\S]*?)<\/lastmod>/)?.[1];
    links.push({ url: text(loc), lastmod: lastmod ? text(lastmod) : null });
  }
  return links;
}

/** The links to send: not sent before, or sent with another lastmod. A link gone from the sitemap is not. */
export function diffForIndexNow(current: SitemapLink[], sent: SentMap): string[] {
  return current
    .filter((link) => !Object.prototype.hasOwnProperty.call(sent, link.url) || sent[link.url] !== link.lastmod)
    .map((link) => link.url)
    .slice(0, INDEXNOW_BATCH);
}

/** The map to keep once `urls` are taken: the sitemap's links that are now as sent. */
export function sentAfter(current: SitemapLink[], sent: SentMap, urls: string[]): SentMap {
  const now = new Set(urls);
  return Object.fromEntries(current
    .filter((link) => now.has(link.url) || (Object.prototype.hasOwnProperty.call(sent, link.url) && sent[link.url] === link.lastmod))
    .map((link) => [link.url, link.lastmod]));
}

export type SubmitResult = { ok: true; status: number } | { ok: false; status: number; error?: string };

/** One POST to IndexNow. 200 and 202 are taken; any other answer comes back with its code. */
export async function submitIndexNow(urls: string[], fetchImpl: typeof fetch = fetch): Promise<SubmitResult> {
  try {
    const res = await fetchImpl(INDEXNOW_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ host: INDEXNOW_HOST, key: INDEXNOW_KEY, keyLocation: INDEXNOW_KEY_LOCATION, urlList: urls }),
    });
    return res.status === 200 || res.status === 202 ? { ok: true, status: res.status } : { ok: false, status: res.status };
  } catch (err) {
    return { ok: false, status: 0, error: err instanceof Error ? err.message : String(err) };
  }
}
