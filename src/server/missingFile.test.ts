import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { isMissingFilePath, spaFallback } from './missingFile';

// seen-aeo-ai-search-task.md, phase 1 item 4: an address that names a file
// (.txt, .xml, .json) and has no file answers 404, not the app's page with
// 200 -- a crawler asking for /llms.txt or /abc.txt must not be handed HTML.
// On Vercel the rule is the rewrite in vercel.json (a file that exists is
// served before any rewrite); the local server has the same rule.
const vercel = JSON.parse(readFileSync('vercel.json', 'utf8')) as {
  rewrites: Array<{ source: string; destination: string }>;
  headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
};
const toApp = vercel.rewrites.find((r) => r.destination === '/index.html')!;
const rewritten = (path: string) => new RegExp(`^${toApp.source}$`).test(path);

const FILES = ['/abc.txt', '/llms.txt', '/robots.txt', '/sitemap.xml', '/nothing.json', '/a/b/feed.xml', '/.well-known/x.json'];
const PAGES = ['/', '/login', '/orders/123', '/p/inv/abc', '/track/a.b', '/الأسعار', '/report.txt/open', '/privacy'];

describe('an address that names a missing file', () => {
  it.each(FILES)('%s is not handed to the app (vercel.json and the local server agree)', (path) => {
    expect(rewritten(path)).toBe(false);
    expect(isMissingFilePath(path)).toBe(true);
  });

  it.each(PAGES)('%s still opens the app', (path) => {
    expect(rewritten(path)).toBe(true);
    expect(isMissingFilePath(path)).toBe(false);
  });

  it('the api, the blog and the hashed assets stay out of the rewrite, as before', () => {
    for (const path of ['/api/leads', '/blog/', '/blog/some-article', '/assets/index-abc.js']) expect(rewritten(path)).toBe(false);
  });

  it('the local server answers 404 in plain text, and the app page otherwise', () => {
    const handler = spaFallback('/dist');
    const res = { status: vi.fn().mockReturnThis(), type: vi.fn().mockReturnThis(), send: vi.fn(), sendFile: vi.fn() };
    handler({ path: '/abc.txt' }, res);
    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.type).toHaveBeenCalledWith('text/plain');
    expect(res.sendFile).not.toHaveBeenCalled();
    handler({ path: '/orders' }, res);
    expect(String(res.sendFile.mock.calls[0][0]).replace(/\\/g, '/')).toMatch(/\/dist\/index\.html$/);
  });

  it('llms.txt is served as plain text in UTF-8 (it is Arabic)', () => {
    const rule = vercel.headers.find((h) => h.source === '/llms.txt');
    expect(rule?.headers).toContainEqual({ key: 'Content-Type', value: 'text/plain; charset=utf-8' });
  });
});
