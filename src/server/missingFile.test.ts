import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { LOGIN_PAGE } from '../../scripts/site/loginPage';
import { isMissingFilePath, OWN_PAGES, spaFallback } from './missingFile';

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
const rewritten = (address: string) => new RegExp(`^${toApp.source}$`).test(address);
const response = () => ({ status: vi.fn().mockReturnThis(), type: vi.fn().mockReturnThis(), send: vi.fn(), sendFile: vi.fn() });
const sent = (res: ReturnType<typeof response>, call = 0) => String(res.sendFile.mock.calls[call][0]).replace(/\\/g, '/');

const FILES = ['/abc.txt', '/llms.txt', '/robots.txt', '/sitemap.xml', '/nothing.json', '/a/b/feed.xml', '/.well-known/x.json', '/orders/export.json'];
// The app's own addresses (src/server/appRoutes.ts; "/" is index.html itself and needs no rewrite).
const PAGES = ['/login', '/orders/123', '/p/inv/abc', '/track/a.b', '/privacy', '/orders/report.txt/open'];

describe('an address that names a missing file', () => {
  it.each(FILES)('%s is not handed to the app (vercel.json and the local server agree)', (address) => {
    expect(rewritten(address)).toBe(false);
    expect(isMissingFilePath(address)).toBe(true);
  });

  it.each(PAGES)('%s still opens the app', (address) => {
    expect(rewritten(address)).toBe(true);
    expect(isMissingFilePath(address)).toBe(false);
  });

  it('the api, the blog and the hashed assets stay out of the rewrite, as before', () => {
    for (const address of ['/api/leads', '/blog/', '/blog/some-article', '/assets/index-abc.js']) expect(rewritten(address)).toBe(false);
  });

  it('the local server answers 404 (in plain text when the build has no 404 page), and the app page otherwise', () => {
    const handler = spaFallback('/dist');
    const res = response();
    handler({ path: '/abc.txt' }, res);
    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.type).toHaveBeenCalledWith('text/plain');
    expect(res.sendFile).not.toHaveBeenCalled();
    handler({ path: '/orders' }, res);
    expect(sent(res)).toMatch(/\/dist\/index\.html$/);
    handler({ path: '/' }, res);
    expect(sent(res, 1)).toMatch(/\/dist\/index\.html$/);
    expect(res.status).toHaveBeenCalledTimes(1);
  });

  it('llms.txt is served as plain text in UTF-8 (it is Arabic)', () => {
    const rule = vercel.headers.find((h) => h.source === '/llms.txt');
    expect(rule?.headers).toContainEqual({ key: 'Content-Type', value: 'text/plain; charset=utf-8' });
  });
});

// seen-seo-geo-final-gaps-task.md, phase 1: an address that is neither a file nor the app's is a real 404.
// Before it, every wrong link came back as the home page with 200.
describe('an address the site does not have', () => {
  it('answers 404 with the 404 page, not the app\'s page with 200', () => {
    const dist = mkdtempSync(path.join(tmpdir(), 'seen-404-'));
    try {
      writeFileSync(path.join(dist, '404.html'), '<h1>404</h1>');
      const handler = spaFallback(dist);
      // A missing file's too, under the app's addresses or not: Vercel answers what no file and no rewrite takes the same way.
      for (const address of ['/this-page-does-not-exist', '/loginx', '/team', '/a/b/c', '/abc.txt', '/orders/export.json']) {
        const res = response();
        handler({ path: address }, res);
        expect(res.status, address).toHaveBeenCalledWith(404);
        expect(sent(res), address).toMatch(/\/404\.html$/);
        expect(res.send, address).not.toHaveBeenCalled();
      }
    } finally {
      rmSync(dist, { recursive: true, force: true });
    }
  });

  it('a build without the 404 page still answers 404', () => {
    const res = response();
    spaFallback('/no-such-dist')({ path: '/loginx' }, res);
    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.sendFile).not.toHaveBeenCalled();
    expect(res.send).toHaveBeenCalledWith('Not found');
  });
});

// seen-geo-visibility-task.md, phase 1 item 5: /login has its own description and H1
// (scripts/site/loginPage.ts writes dist/login.html; vercel.json rewrites /login to it).
describe('/login is answered with its own page', () => {
  it('the local server sends login.html for /login alone, and the app page for the app\'s other addresses', () => {
    const dist = mkdtempSync(path.join(tmpdir(), 'seen-login-'));
    try {
      writeFileSync(path.join(dist, LOGIN_PAGE.file), '<h1>login</h1>');
      const handler = spaFallback(dist);
      const res = response();
      handler({ path: LOGIN_PAGE.path }, res);
      expect(sent(res)).toMatch(/\/login\.html$/);
      for (const [i, address] of ['/login/', '/login/x', '/orders', '/reset-password', '/partner/login'].entries()) {
        handler({ path: address }, res);
        expect(sent(res, i + 1), address).toMatch(/\/index\.html$/);
      }
      expect(res.status).not.toHaveBeenCalled();
    } finally {
      rmSync(dist, { recursive: true, force: true });
    }
  });

  it('a build that did not write it (npm run dev, an older dist) sends the app page as before', () => {
    const res = response();
    spaFallback('/no-such-dist')({ path: '/login' }, res);
    expect(sent(res)).toMatch(/\/no-such-dist\/index\.html$/);
  });

  it('vercel.json names the same file for the same address', () => {
    expect(vercel.rewrites.find((r) => r.source === LOGIN_PAGE.path)?.destination).toBe(`/${LOGIN_PAGE.file}`);
    expect(OWN_PAGES).toEqual({ [LOGIN_PAGE.path]: LOGIN_PAGE.file });
  });
});
