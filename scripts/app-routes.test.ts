import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { APP_ROUTE_PARTS, appRewriteSource, isAppPath } from '../src/server/appRoutes';
import { appRouteParts, appRoutePaths, firstParts } from './app-routes';
import { SITE_PAGES } from './site/clusterLinks';

// seen-seo-geo-final-gaps-task.md, phase 1 item 3: the guard. The app's page answers only the
// addresses in src/server/appRoutes.ts; everything else is a 404. A route added to src/App.tsx
// without its first part in that list -- or a list that vercel.json does not follow -- would turn
// a real screen into a 404, so this fails first.
const vercel = JSON.parse(readFileSync('vercel.json', 'utf8')) as { rewrites: Array<{ source: string; destination: string }> };
const toApp = vercel.rewrites.filter((r) => r.destination === '/index.html');
const rewritten = (path: string) => new RegExp(`^${toApp[0].source}$`).test(path);

describe('the app\'s addresses, read from App.tsx', () => {
  it('every route\'s first part is in the list, and the list names nothing App.tsx does not have', () => {
    expect([...APP_ROUTE_PARTS].sort(), 'a route was added to or removed from src/App.tsx: update APP_ROUTE_PARTS in src/server/appRoutes.ts and the rewrite in vercel.json').toEqual(appRouteParts());
  });

  it('nested routes count under their parent: "/admin/*" holds "/audit"', () => {
    const paths = appRoutePaths(`
      const A = () => <Routes>
        <Route path="/track/:token" element={<T />} />
        <Route path="/admin/*" element={<Shell><Routes><Route path="/audit" element={<X />} /><Route path="*" element={<N />} /></Routes></Shell>} />
        <Route path="/*" element={<Routes><Route path="/" element={<H />} /><Route path="/orders/new" element={<O />} /></Routes>} />
      </Routes>;`);
    expect(paths).toEqual(['/', '/*', '/admin/*', '/admin/audit', '/orders/new', '/track/:token']);
    expect(firstParts(paths)).toEqual(['admin', 'orders', 'track']);
  });

  it('a route that starts with a parameter would take every address: refused', () => {
    expect(() => firstParts(['/:anything'])).toThrow(/every address/);
  });
});

describe('vercel.json hands the app the same addresses', () => {
  it('one rewrite to /index.html, and it is the one the list makes', () => {
    expect(toApp).toHaveLength(1);
    expect(toApp[0].source).toBe(appRewriteSource());
  });

  const APP = ['/login', '/login/', '/start', '/orders/new', '/orders/123', '/track/abc', '/track/a.b', '/p/inv/abc', '/q/t', '/d/t', '/measurements/t',
    '/partner/login', '/partner/referrals', '/privacy', '/terms', '/admin/audit', '/customers/9/edit', '/403', '/reset-password', '/my-work'];
  it.each(APP)('%s opens the app', (path) => {
    expect(rewritten(path)).toBe(true);
    expect(isAppPath(path)).toBe(true);
  });

  const NOT = ['/this-page-does-not-exist', '/loginx', '/order', '/orders-old/1', '/audit', '/team', '/wp-admin', '/a/b/c', '/Login', '/pricing', '/tailoring-software-jeddah/x'];
  it.each(NOT)('%s is not the app\'s: a 404, or the file of that name', (path) => {
    expect(rewritten(path)).toBe(false);
    expect(isAppPath(path)).toBe(false);
  });

  it('the root is the app\'s page itself (index.html), with no rewrite', () => {
    expect(isAppPath('/')).toBe(true);
    expect(rewritten('/')).toBe(false);
  });

  it('the api, the blog, the hashed assets and a named file stay out, as before', () => {
    for (const path of ['/api/leads', '/blog/', '/blog/some-article', '/assets/index-abc.js', '/orders/export.json', '/track/a.txt']) expect(rewritten(path)).toBe(false);
  });
});

// Phase 1 item 5: the installed app. It opens at an address of the app, and its worker's page rule is
// untouched: the network's answer first (a 404 stays a 404), the precached index.html only when the
// network does not answer -- so a screen opened offline is still the app.
describe('the installed app (PWA)', () => {
  const config = readFileSync('vite.config.ts', 'utf8');

  it('starts at an address of the app, and names no other entry', () => {
    const starts = [...config.matchAll(/start_url:\s*'([^']+)'/g)].map((m) => m[1]);
    expect(starts).toEqual(['/']);
    for (const start of starts) expect(isAppPath(start)).toBe(true);
    expect(config).not.toMatch(/\bshortcuts:/);
  });

  it('navigateFallback stays off; offline, a page is the precached index.html', () => {
    expect(config).toContain('navigateFallback: null');
    expect(config).toContain("precacheFallback: { fallbackURL: 'index.html' }");
  });

  // seen-english-urls-task.md: the worker told the site's pages from the app by their Arabic addresses.
  // With English addresses it took /pricing for a screen of the app: on a slow line (3 seconds with no
  // answer) or offline, a visitor who has the worker got the app's page in its place.
  it('the worker leaves the site\'s own pages to the network, by their English addresses and by the old Arabic ones', () => {
    const literal = /&& !\/(\^.+)\/i\.test\(url\.pathname\)/.exec(config);
    expect(literal, 'the page rule\'s list of what is not the app').not.toBeNull();
    const notTheApp = new RegExp(literal![1], 'i');
    const pages = Object.values(SITE_PAGES).filter((p) => p.kind !== 'home').map((p) => p.path);
    // seen-clothing-direction-task.md: the curtains page is gone; seen-ready-made-vertical-task.md: the ready-made page came.
    expect(pages).toHaveLength(8);
    for (const page of pages) for (const address of [page, `${page}/`]) expect(notTheApp.test(address), address).toBe(true);
    for (const address of ['/blog/', '/blog/how-to-measure-a-thobe', '/sitemap.xml', '/robots.txt', '/api/leads', encodeURI('/الأسعار'), encodeURI('/blog/منصة-سين-ايش-هي-ولمين').toLowerCase()]) {
      expect(notTheApp.test(address), address).toBe(true);
    }
    // The app's own addresses stay the worker's: offline they are the precached page.
    for (const address of ['/', '/login', '/orders', '/orders/123', '/settings', '/p/inv/abc', '/track/a.b']) {
      expect(notTheApp.test(address), address).toBe(false);
      expect(isAppPath(address), address).toBe(true);
    }
    // An address that only starts like a page is not that page.
    for (const address of ['/pricing-rules', '/about-us/team', '/pricingx']) expect(notTheApp.test(address), address).toBe(false);
  });
});
