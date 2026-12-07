import { expect, test } from '@playwright/test';
import { db } from './db';
import { signIn } from './helpers';

// Golden path 20 (seen-seo-home-landing-pages-task.md, phases 2 and 4): the
// six static pages open at their Arabic addresses (typed, and percent-encoded
// as a search engine links them), each with one H1; a waiting page's
// «سجل اهتمامك» lands in public.leads and only then says so. Phase 3: "/"
// answers with the home page's text before any JavaScript; a visitor sees it
// without an iframe; someone signed in never sees it, not for one frame.
const HOME_H1 = 'نظام إدارة محلات الخياطة والتفصيل في السعودية';
const PAGES = [
  ['/برنامج-محل-خياطة-رجالي', 'برنامج محل خياطة رجالي يمسك الطلب من المقاس لين التسليم'],
  ['/فاتورة-زاتكا-لمحل-الخياطة', 'فاتورة زاتكا لمحل الخياطة من نفس طلب الثوب'],
  ['/برنامج-خياط-الرياض', 'برنامج لمحلات الخياطة في الرياض، ونجهزه في محلك'],
  ['/برنامج-خياط-جدة', 'برنامج لمحلات الخياطة في جدة، من شركة من جدة'],
  ['/نظام-مشغل-نسائي', 'نظام للمشاغل النسائية من سين: سجل اهتمامك'],
  ['/برنامج-ستائر-وتنجيد', 'برنامج لمحلات الستائر والتنجيد من سين: سجل اهتمامك'],
  // seen-aeo-ai-search-task.md, phase 2.
  ['/الأسعار', 'كم سعر سين لمحل الخياطة؟'],
  ['/عن-سين', 'عن سين'],
] as const;

const phone = () => `05${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;
const sent: string[] = [];
test.afterAll(async () => {
  if (sent.length) await db().from('leads').delete().in('phone', sent);
});

test('each page opens at its Arabic address, encoded or not, with one H1 and no app shell', async ({ page, request }) => {
  for (const [path, h1] of PAGES) {
    const res = await request.get(encodeURI(path));
    expect(res.status(), path).toBe(200);
    const html = await res.text();
    expect(html.match(/<h1[\s>]/g), path).toHaveLength(1);
    expect(html, path).not.toContain('id="root"');
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(h1);
  }
});

// seen-aeo-ai-search-task.md, phase 1: what a crawler that runs no JavaScript
// asks for. (This build is not production, so robots.txt closes the site.)
test('for crawlers: llms.txt and robots.txt are plain text, and a missing file is 404, not the app', async ({ request }) => {
  const llms = await request.get('/llms.txt');
  expect(llms.status()).toBe(200);
  expect(llms.headers()['content-type']).toMatch(/^text\/plain/);
  const text = await llms.text();
  expect(text.startsWith('# سين\n')).toBe(true);
  for (const [path] of PAGES) expect(text, path).toContain(`](https://www.seentech.io${path})`);
  expect(text).toMatch(/\]\(https:\/\/www\.seentech\.io\/blog\/[^)]+\): \S/);
  const robots = await request.get('/robots.txt');
  expect(robots.headers()['content-type']).toMatch(/^text\/plain/);
  expect(await robots.text()).toBe('User-agent: *\nDisallow: /\n');
  expect((await request.get('/sitemap.xml')).headers()['content-type']).toMatch(/xml/);
  for (const missing of ['/abc.txt', '/nothing.json', '/feed.xml']) {
    const res = await request.get(missing);
    expect(res.status(), missing).toBe(404);
    expect(await res.text(), missing).not.toContain('id="root"');
  }
});

test('«الأسعار» states the price as text and «عن سين» the company, with no JavaScript, and both are in the sitemap', async ({ request }) => {
  const pricing = await (await request.get(encodeURI('/الأسعار'))).text();
  expect(pricing).toContain('999 ريال بالسنة');
  expect(pricing).toContain('"@type":"Offer"');
  const about = await (await request.get(encodeURI('/عن-سين'))).text();
  expect(about).toContain('شركة سين تكنولوجي');
  expect(about).toContain('"legalName":"شركة سين تكنولوجي"');
  const sitemap = await (await request.get('/sitemap.xml')).text();
  for (const path of ['/الأسعار', '/عن-سين']) expect(sitemap, path).toContain(`<loc>https://www.seentech.io${path}</loc>`);
});

test('a landing page: «ابدأ الآن» opens the sign-up screen, and the article box leads back to it', async ({ page }) => {
  await page.goto('/برنامج-محل-خياطة-رجالي');
  await expect(page.locator('a[data-track="cta_page"]')).toHaveAttribute('href', /\/login\?view=register$/);
  await page.goto('/blog/مقاسات-الثوب-الرجالي-دليل-صاحب-المحل');
  await page.locator('a[data-track="cluster_link"]').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(PAGES[0][1]);
});

test('a waiting page: the sign-up is saved with its city and kind of work, then the page says so', async ({ page }) => {
  const mobile = phone();
  sent.push(mobile);
  await page.goto('/نظام-مشغل-نسائي');
  await page.getByLabel('اسم المحل').fill('مشغل الفحص الذهبي');
  await page.getByLabel('الجوال').fill(mobile);
  await page.getByLabel('المدينة').fill('جدة');
  await page.getByLabel('نوع الشغل').selectOption('dresses');
  const success = page.getByText('سجلنا اهتمامك، ونبلغك أول ما تنفتح النسخة.');
  await expect(success).toBeHidden();
  await page.locator('form[data-lead-kind] button[type=submit]').click();
  await expect(success).toBeVisible({ timeout: 20_000 });
  const { data } = await db().from('leads').select('source, status, city, interest').eq('phone', mobile);
  expect(data).toEqual([{ source: 'waitlist_womens', status: 'waitlist', city: 'جدة', interest: 'dresses' }]);
});

test('"/" without JavaScript: one H1 with the new text, the four sections, the five questions, the structured data', async ({ request }) => {
  const res = await request.get('/');
  expect(res.status()).toBe(200);
  const html = await res.text();
  expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
  expect(html).toContain(`<h1>${HOME_H1}</h1>`);
  for (const h2 of ['وين يضيع الشغل في محل الخياطة؟', 'ايش يسوي سين في محلك؟', 'كيف نبدأ معك؟', 'كم سعر سين؟']) expect(html).toContain(`<h2>${h2}</h2>`);
  expect(html.match(/<details class="q">/g)).toHaveLength(5);
  expect(html).toContain('<link rel="canonical" href="https://www.seentech.io/" />');
  const data = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
  expect(data.map((d) => d['@type'])).toEqual(['Organization', 'SoftwareApplication', 'FAQPage']);
  for (const old of ['معتمد من زاتكا', 'على مدار الساعة', 'نسخ احتياطي تلقائي', '<iframe']) expect(html).not.toContain(old);
});

test("a visitor: the home page shows without an iframe, stays through the app's start, and its links work", async ({ page }) => {
  await page.goto('/');
  const landing = page.locator('#seen-landing');
  await expect(landing.getByRole('heading', { level: 1 })).toHaveText(HOME_H1);
  // The app has started (the page has left #root for its place beside it) and it is still there.
  await expect(page.locator('body > #seen-landing')).toBeVisible();
  await expect(page.locator('iframe')).toHaveCount(0);
  // A link in the text is a real page; back, and the sign-up button is the app's own screen.
  await landing.locator('.sec-body a[data-page]').first().click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(PAGES[0][1]);
  await page.goto('/');
  await landing.locator('a[data-track="cta_hero"]').click();
  await expect(page).toHaveURL(/\/login\?view=register/);
  await expect(landing).toBeHidden();
});

// seen-landing-restore-design-task.md, phase 1: the partners' programme is a
// gift alone beside sign-in at every width, and one link in the footer.
test("a visitor: the partners' gift is 44 by 44 with no text at a phone's and a desktop's width, and opens the partners' sign-in", async ({ page }) => {
  for (const width of [390, 820, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    const gift = page.locator('#seen-landing .nav-cta').getByRole('link', { name: 'برنامج الشركاء' });
    await expect(gift, `at ${width}`).toBeVisible();
    await expect(gift).toHaveText('');
    const box = (await gift.boundingBox())!;
    expect([Math.round(box.width), Math.round(box.height)], `at ${width}`).toEqual([44, 44]);
    // Beside «تسجيل الدخول», on its line.
    const signIn = (await page.locator('#seen-landing .nav-cta a[href="/login"]').boundingBox())!;
    expect(Math.abs(box.y + box.height / 2 - (signIn.y + signIn.height / 2)), `at ${width}`).toBeLessThan(2);
    expect(signIn.height, `at ${width}`).toBeGreaterThanOrEqual(44);
    await expect(page.locator('#seen-landing .nav-links a[href="/partner/login"]')).toHaveCount(0);
    await expect(page.locator('#seen-landing footer a[href="/partner/login"]')).toHaveText('برنامج الشركاء');
  }
  await page.locator('#seen-landing .nav-cta').getByRole('link', { name: 'برنامج الشركاء' }).click();
  await expect(page).toHaveURL(/\/partner\/login/);
});

test('signed in: "/" goes to the shop, and the home page is never on screen on the way', async ({ page }) => {
  await signIn(page, 'owner');
  // Every frame from the page's first one: was the home page displayed?
  await page.addInitScript(() => {
    const w = window as unknown as { __landingSeen: boolean };
    w.__landingSeen = false;
    const look = () => {
      const node = document.getElementById('seen-landing');
      if (node && getComputedStyle(node).display !== 'none') w.__landingSeen = true;
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await page.goto('/');
  await expect(page.getByText('محل الاختبار الآلي').first()).toBeVisible();
  await expect(page.locator('#seen-landing')).toBeHidden();
  expect(await page.evaluate(() => (window as unknown as { __landingSeen: boolean }).__landingSeen)).toBe(false);
  // In the app the page is out of the document: its fields cannot be taken for the app's.
  await expect(page.locator('#leadForm')).toHaveCount(0);
  // And another address of the app never shows it either.
  await page.goto('/customers');
  await expect(page.locator('#seen-landing')).toBeHidden();
  expect(await page.evaluate(() => (window as unknown as { __landingSeen: boolean }).__landingSeen)).toBe(false);
});
