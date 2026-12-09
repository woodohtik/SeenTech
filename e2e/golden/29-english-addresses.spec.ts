import { expect, test } from '@playwright/test';

// Golden path 29 (seen-english-urls-task.md, phase 4): the site's pages and articles have English
// addresses, and every Arabic address they had answers 301 to the new one -- search engines and
// links already shared hold the old ones. Asked of the server the paths run on (server.ts and
// dist/redirects.json); Vercel answers from vercel.json's redirects, built from the same table
// (scripts/site/redirects.test.ts keeps the two together).
const OLD: [old: string, now: string][] = [
  ['/الأسعار', '/pricing'],
  ['/عن-سين', '/about'],
  ['/برنامج-محل-خياطة-رجالي', '/mens-tailoring-software'],
  ['/فاتورة-زاتكا-لمحل-الخياطة', '/zatca-e-invoicing'],
  // Typed by hand: no hamza, «ه» for «ة».
  ['/الاسعار', '/pricing'],
  ['/برنامج-خياط-جده', '/tailoring-software-jeddah'],
  ['/blog/طريقة-أخذ-مقاسات-الثوب-بالمتر-خطوة-بخطوة', '/blog/how-to-measure-a-thobe'],
  ['/blog/منصة-سين-ايش-هي-ولمين', '/blog/what-is-seen-platform'],
  // An article that was deleted in November 2026: to the one that took its subject.
  ['/blog/كيف-تتابع-طلبات-التفصيل-بدون-ما-يضيع-طلب', '/blog/tracking-tailor-orders-intake-to-delivery'],
];
const pathOf = (url: string) => new URL(url).pathname.replace(/(.)\/$/, '$1');

test('an old Arabic address answers 301 to its English one, in one step, however it is written', async ({ request }) => {
  for (const [old, now] of OLD) {
    const encoded = encodeURI(old);
    for (const form of [encoded, `${encoded}/`, encoded.toLowerCase()]) {
      const res = await request.get(form, { maxRedirects: 0 });
      expect(res.status(), form).toBe(301);
      expect(res.headers().location, form).toBe(now);
    }
  }
});

test('what comes after "?" goes with it', async ({ request }) => {
  const res = await request.get(`${encodeURI('/الأسعار')}?utm_source=haraj&ref=1`, { maxRedirects: 0 });
  expect(res.status()).toBe(301);
  expect(res.headers().location).toBe('/pricing?utm_source=haraj&ref=1');
});

test('the English addresses open, and each page says it is itself', async ({ request }) => {
  for (const now of new Set(OLD.map(([, to]) => to))) {
    const res = await request.get(now);
    expect(res.status(), now).toBe(200);
    expect(pathOf(res.url()), now).toBe(now);
    const html = await res.text();
    expect(html, now).toContain(`<link rel="canonical" href="https://www.seentech.io${now}">`);
    expect(html, now).toContain(`<meta property="og:url" content="https://www.seentech.io${now}">`);
  }
});

test('in a browser: the old pricing link lands on /pricing, and an old article link on its article', async ({ page }) => {
  await page.goto(encodeURI('/الأسعار'));
  expect(pathOf(page.url())).toBe('/pricing');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('كم سعر سين لمحل الخياطة؟');

  await page.goto(`${encodeURI('/blog/طريقة-أخذ-مقاسات-الثوب-بالمتر-خطوة-بخطوة')}#faq`);
  expect(pathOf(page.url())).toBe('/blog/how-to-measure-a-thobe');
  // The part after "#" is the browser's, and it keeps it.
  expect(new URL(page.url()).hash).toBe('#faq');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('طريقة أخذ مقاسات الثوب بالمتر خطوة بخطوة');
});

test('an address that never was is still a 404, Arabic or not', async ({ request }) => {
  for (const address of ['/الأسعارx', '/الأسعار/x', '/blog/مقالة-ما-انكتبت', '/blog/how-to-measure-a-thobe-x', '/سين']) {
    const res = await request.get(encodeURI(address), { maxRedirects: 0 });
    expect(res.status(), address).toBe(404);
  }
});

test('the sitemap and llms.txt name English addresses only', async ({ request }) => {
  const sitemap = await (await request.get('/sitemap.xml')).text();
  const locs = [...sitemap.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1]);
  expect(locs.length).toBeGreaterThan(30);
  for (const loc of locs) expect(loc, loc).toMatch(/^https:\/\/www\.seentech\.io[a-z0-9/.-]*$/);
  for (const now of ['/pricing', '/about', '/mens-tailoring-software', '/blog/how-to-measure-a-thobe']) expect(locs, now).toContain(`https://www.seentech.io${now}`);

  const llms = await (await request.get('/llms.txt')).text();
  for (const address of llms.match(/https:\/\/www\.seentech\.io[^\s)]*/g) ?? []) expect(address, address).toMatch(/^https:\/\/www\.seentech\.io[a-z0-9/.-]*$/);
  expect(llms).toContain('https://www.seentech.io/pricing');
});
