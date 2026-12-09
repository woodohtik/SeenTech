import { expect, test } from '@playwright/test';
import { APP_ROUTE_PARTS } from '../../src/server/appRoutes';

// Golden path 24 (seen-seo-geo-final-gaps-task.md, phases 1 and 3): an address the site does not
// have is a real 404 with the 404 page -- before, every wrong link came back as the home page with
// 200 -- and every address of the app still opens the app from its own link. Asked of the server the
// paths run on (server.ts), which holds the same rule as the rewrite in vercel.json
// (scripts/app-routes.test.ts keeps the two and src/App.tsx together).
const H1 = 'الصفحة اللي تدورها مو موجودة';
const WRONG = ['/this-page-does-not-exist', '/loginx', '/team', '/audit', '/a/b/c', '/wp-login.php', '/tailoring-software-jeddah/x'];

test('a wrong address answers 404 with the 404 page, never the home page', async ({ request }) => {
  for (const address of WRONG) {
    const res = await request.get(encodeURI(address));
    expect(res.status(), address).toBe(404);
    const html = await res.text();
    expect(html, address).toContain(`<h1>${H1}</h1>`);
    expect(html, address).toContain('<meta name="robots" content="noindex">');
    expect(html, address).not.toContain('id="root"');
  }
});

test('the 404 page in a browser: its text, the way home and the site\'s pages', async ({ page }) => {
  const res = await page.goto('/this-page-does-not-exist/at-all');
  expect(res!.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(H1);
  await expect(page.getByRole('link', { name: 'ابدأ الآن' }).first()).toBeVisible();
  await expect(page.getByRole('link', { name: 'الأسعار' }).first()).toBeVisible();
  // It is served two folders deep: its links still start at the site's root.
  await page.locator('main').getByRole('link', { name: 'الرئيسية' }).click();
  await expect(page).toHaveURL(/\/$/);
});

test('every address of the app opens the app from its own link', async ({ request }) => {
  const addresses = ['/', ...APP_ROUTE_PARTS.flatMap((part) => [`/${part}`, `/${part}/abc`]), '/orders/new', '/p/inv/abc', '/partner/login', '/customers/1/edit', '/admin/audit'];
  for (const address of addresses) {
    const res = await request.get(address);
    expect(res.status(), address).toBe(200);
    expect(await res.text(), address).toContain('id="root"');
  }
});

test('the files and the site\'s pages are as they were', async ({ request }) => {
  for (const [address, type] of [['/robots.txt', 'text/plain'], ['/llms.txt', 'text/plain'], ['/sitemap.xml', 'xml']] as const) {
    const res = await request.get(address);
    expect(res.status(), address).toBe(200);
    expect(res.headers()['content-type'], address).toContain(type);
  }
  // A file that is not there is still a 404, under the app's addresses too: never the app's page with 200.
  for (const address of ['/abc.txt', '/orders/export.json']) {
    const missing = await request.get(address);
    expect(missing.status(), address).toBe(404);
    expect(await missing.text(), address).not.toContain('id="root"');
  }
  for (const address of ['/pricing', '/about', '/blog/']) {
    const res = await request.get(encodeURI(address));
    expect(res.status(), address).toBe(200);
    expect(await res.text(), address).not.toContain(H1);
  }
  // The sitemap dates the site's pages (phase 2), and the blog's first page has its share image.
  const sitemap = await (await request.get('/sitemap.xml')).text();
  for (const address of ['/', '/pricing', '/about', '/tailoring-software-jeddah']) {
    expect(sitemap, address).toMatch(new RegExp(`<loc>https://www\\.seentech\\.io${address}</loc><lastmod>\\d{4}-\\d{2}-\\d{2}</lastmod>`));
  }
  expect(await (await request.get('/blog/')).text()).toContain('<meta property="og:image" content="https://www.seentech.io/blog/share.png">');
  expect((await request.get('/blog/share.png')).headers()['content-type']).toContain('image/png');
});
