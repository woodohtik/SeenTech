import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { INDEXNOW_HOST, INDEXNOW_KEY, INDEXNOW_KEY_LOCATION } from '../shared/indexnow';
import { INDEXNOW_BATCH, diffForIndexNow, parseSitemap, submitIndexNow } from './indexnow';

// seen-indexnow-task.md: Bing (and Yandex, Naver, Seznam) told of a new or changed page as soon as it is live.
const ROOT = path.resolve(__dirname, '..', '..');
const SITEMAP = fs.readFileSync(path.join(__dirname, '__fixtures__', 'sitemap.xml'), 'utf8'); // scripts/build-blog.ts's, 14 Dec 2026

describe('the sitemap, read', () => {
  it('gives every link of the real sitemap with its lastmod', () => {
    const links = parseSitemap(SITEMAP);
    expect(links).toHaveLength(46);
    expect(links[0]).toEqual({ url: 'https://www.seentech.io/', lastmod: '2026-12-09' });
    expect(links.every((l) => l.url.startsWith('https://www.seentech.io/'))).toBe(true);
    expect(new Set(links.map((l) => l.url)).size).toBe(46);
  });

  it('a link without a date, or with spaces and entities, is read as it is meant', () => {
    expect(parseSitemap('<urlset><url>\n  <loc> https://www.seentech.io/a?x=1&amp;y=2 </loc>\n</url><url><loc>https://www.seentech.io/b</loc><lastmod>2026-12-01</lastmod></url></urlset>'))
      .toEqual([{ url: 'https://www.seentech.io/a?x=1&y=2', lastmod: null }, { url: 'https://www.seentech.io/b', lastmod: '2026-12-01' }]);
    expect(parseSitemap('<html>not a sitemap</html>')).toEqual([]);
  });
});

describe('what is sent', () => {
  const now = [
    { url: 'https://www.seentech.io/', lastmod: '2026-12-09' },
    { url: 'https://www.seentech.io/blog/new', lastmod: '2026-12-14' },
    { url: 'https://www.seentech.io/pricing', lastmod: '2026-12-14' },
  ];
  const sent = { 'https://www.seentech.io/': '2026-12-09', 'https://www.seentech.io/pricing': '2026-12-01', 'https://www.seentech.io/gone': '2026-11-01' };

  it('the new and the changed go; the same and the removed do not', () => {
    expect(diffForIndexNow(now, sent)).toEqual(['https://www.seentech.io/blog/new', 'https://www.seentech.io/pricing']);
  });

  it('the first run sends every link; nothing new sends nothing', () => {
    expect(diffForIndexNow(now, {})).toHaveLength(3);
    expect(diffForIndexNow(now, Object.fromEntries(now.map((l) => [l.url, l.lastmod])))).toEqual([]);
  });

  it('at most 10,000 links in one request (IndexNow\'s limit)', () => {
    const many = Array.from({ length: 10_005 }, (_, i) => ({ url: `https://www.seentech.io/p${i}`, lastmod: null }));
    expect(INDEXNOW_BATCH).toBe(10_000);
    expect(diffForIndexNow(many, {})).toHaveLength(10_000);
  });
});

describe('the request to IndexNow', () => {
  it('posts host, key, keyLocation and the links as JSON; 202 is taken', async () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 202 }));
    expect(await submitIndexNow(['https://www.seentech.io/blog/new'], fetchImpl)).toEqual({ ok: true, status: 202 });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.indexnow.org/indexnow');
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>)['Content-Type']).toBe('application/json; charset=utf-8');
    expect(JSON.parse(String(init.body))).toEqual({ host: INDEXNOW_HOST, key: INDEXNOW_KEY, keyLocation: INDEXNOW_KEY_LOCATION, urlList: ['https://www.seentech.io/blog/new'] });
  });

  it('200 is taken too; 400, 403, 422 and 429 come back with their code', async () => {
    expect(await submitIndexNow(['u'], async () => new Response(null, { status: 200 }))).toEqual({ ok: true, status: 200 });
    for (const status of [400, 403, 422, 429]) {
      expect(await submitIndexNow(['u'], async () => new Response('no', { status }))).toEqual({ ok: false, status });
    }
  });

  it('a network failure is a failure, not a throw', async () => {
    expect(await submitIndexNow(['u'], async () => { throw new Error('offline'); })).toEqual({ ok: false, status: 0, error: 'offline' });
  });
});

describe('the key file', () => {
  it('is 32 hex characters, on www.seentech.io', () => {
    expect(INDEXNOW_KEY).toMatch(/^[0-9a-f]{32}$/);
    expect(INDEXNOW_HOST).toBe('www.seentech.io');
    expect(INDEXNOW_KEY_LOCATION).toBe(`https://www.seentech.io/${INDEXNOW_KEY}.txt`);
  });

  it(`public/<key>.txt holds the key and nothing else (no line at its end)`, () => {
    expect(fs.readFileSync(path.join(ROOT, 'public', `${INDEXNOW_KEY}.txt`), 'utf8')).toBe(INDEXNOW_KEY);
  });

  it('no rewrite or redirect of vercel.json takes /<key>.txt (it is served as the file)', () => {
    const vercel = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8')) as { rewrites?: Array<{ source: string }>; redirects?: Array<{ source: string }> };
    const file = `/${INDEXNOW_KEY}.txt`;
    // Vercel's sources are path-to-regexp; these are plain groups and alternations, so read as a regex anchored whole.
    for (const rule of [...(vercel.rewrites ?? []), ...(vercel.redirects ?? [])]) {
      expect(new RegExp(`^${rule.source}$`).test(file), rule.source).toBe(false);
    }
  });
});
