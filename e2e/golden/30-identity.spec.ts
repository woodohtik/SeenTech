import { expect, test } from '@playwright/test';

// Golden path 30 (seen-geo-visibility-task.md, phases 1 to 3): who Seen is, as a search engine
// and an AI assistant are told it -- the company's name, its city, its unified number and its
// official accounts, the same everywhere -- and /login with a description and an H1 of its own.
const UNIFIED = '7055324813';
const X = 'https://x.com/getseentech';
// seen-clothing-direction-task.md: clothing shops, made to measure and ready-made; LinkedIn is an
// account under the page, Crunchbase only one of the structured data's sameAs.
const LINKEDIN = 'https://www.linkedin.com/company/getseentech';
const CRUNCHBASE = 'https://www.crunchbase.com/organization/seen-seentech-io';
const ACCOUNTS = [X, LINKEDIN];
const SENTENCE = `سين (seentech.io) نظام لإدارة محلات الملابس في السعودية، تفصيل وجاهز، من شركة سين تكنولوجي في جدة، الرقم الوطني الموحد ${UNIFIED}.`;
const LOGIN_DESCRIPTION = 'دخول أصحاب المحلات وموظفينهم إلى نظام سين لإدارة محلات الخياطة';

const jsonLd = (html: string): Array<Record<string, any>> =>
  [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
const meLinks = (html: string): string[] => [...html.matchAll(/<a href="([^"]+)"[^>]*\srel="me noopener"/g)].map((m) => m[1]);

test('the home page and «عن سين» name the company in their structured data, and the footer links the same accounts', async ({ request }) => {
  for (const address of ['/', '/about']) {
    const html = await (await request.get(address)).text();
    const org = jsonLd(html).find((d) => d['@type'] === 'Organization')!;
    expect(org, address).toBeTruthy();
    expect(org.legalName).toBe('شركة سين تكنولوجي');
    expect(org.alternateName).toEqual(['Seen', 'سين لإدارة محلات الخياطة']);
    expect(org.identifier).toEqual({ '@type': 'PropertyValue', propertyID: 'الرقم الوطني الموحد', value: UNIFIED });
    expect(org.address).toMatchObject({ '@type': 'PostalAddress', addressLocality: 'جدة', postalCode: '22252', addressCountry: 'SA' });
    expect(org.address.streetAddress).toContain('3261');
    expect(org.areaServed).toBe('SA');
    expect(org.sameAs).toEqual([...ACCOUNTS, CRUNCHBASE]);
    // The icons under the page are the structured data's accounts, in its order.
    expect(meLinks(html), address).toEqual(ACCOUNTS);
  }
});

test('the blog and an article carry the same accounts under them', async ({ request }) => {
  for (const address of ['/blog/', '/blog/how-to-measure-a-thobe', '/pricing']) {
    expect(meLinks(await (await request.get(address)).text()), address).toEqual(ACCOUNTS);
  }
});

test('the accounts under the page are links a finger can press', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/about');
  const links = page.locator('.biz-social a');
  await expect(links).toHaveCount(2);
  for (const [i, [href, name]] of [[X, 'سين في X'], [LINKEDIN, 'سين في LinkedIn']].entries()) {
    await expect(links.nth(i)).toHaveAttribute('href', href);
    await expect(links.nth(i)).toHaveAttribute('aria-label', name);
    const box = (await links.nth(i).boundingBox())!;
    expect(box.width, name).toBeGreaterThanOrEqual(44);
    expect(box.height, name).toBeGreaterThanOrEqual(44);
  }
  // On the home page too, in the middle of the footer like the lines above it (it has its own styles).
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  const icons = await page.locator('#seen-landing .biz-social a').evaluateAll((els) => els.map((el) => { const r = el.getBoundingClientRect(); return [r.left, r.right, r.width]; }));
  expect(icons).toHaveLength(2);
  expect(Math.abs((Math.min(...icons.map((b) => b[0])) + Math.max(...icons.map((b) => b[1]))) / 2 - 640)).toBeLessThan(40);
  for (const b of icons) expect(b[2]).toBeGreaterThanOrEqual(44);
});

test('llms.txt and «عن سين» open with who Seen is', async ({ request, page }) => {
  const txt = await (await request.get('/llms.txt')).text();
  expect(txt.split('\n').slice(0, 3)).toEqual(['# سين', '', `> ${SENTENCE}`]);
  expect(txt).toContain(`## روابط\n\n- [سين في X](${X})\n- [سين في LinkedIn](${LINKEDIN})`);
  await page.goto('/about');
  await expect(page.locator('p.lede')).toContainText(SENTENCE);
});

test('/login answers with its own description and one H1, before any script', async ({ request }) => {
  const res = await request.get('/login');
  expect(res.status()).toBe(200);
  const html = await res.text();
  expect(html).toContain(`<meta name="description" content="${LOGIN_DESCRIPTION}" />`);
  expect(html).toContain('<title>تسجيل الدخول | سين</title>');
  expect(html).toContain('<link rel="canonical" href="https://www.seentech.io/login" />');
  expect(html).not.toContain('application/ld+json');
  // The home page waits in a <template>: outside it the page has one H1.
  const outside = html.replace(/<template[\s\S]*<\/template>/, '');
  expect(outside.match(/<h1[\s>]/g)).toHaveLength(1);
  expect(outside).toContain('<h1>مرحباً بك مجدداً</h1>');
  // It is not one of the site's pages.
  expect(await (await request.get('/sitemap.xml')).text()).not.toContain('/login');
});

test('the sign-in screen opens on it, with the greeting as its one H1', async ({ page }) => {
  await page.goto('/login');
  const h1 = page.getByRole('heading', { level: 1 });
  await expect(h1).toHaveCount(1, { timeout: 30_000 });
  await expect(h1).toHaveText('مرحباً بك مجدداً');
  await expect(page.locator('#seen-landing')).toHaveCount(0);
  await expect(page).toHaveTitle('تسجيل الدخول | سين');
});

test('whoever opens /login and goes to the home page without a reload gets the home page, with its title', async ({ page }) => {
  await page.goto('/login');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('مرحباً بك مجدداً', { timeout: 30_000 });
  // The app's own router, as its links use it: no new page is loaded.
  await page.evaluate(() => { window.history.pushState({}, '', '/'); window.dispatchEvent(new PopStateEvent('popstate')); });
  await expect(page.locator('#seen-landing h1')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('#seen-landing section').first()).toBeVisible();
  await expect(page).toHaveTitle(/نظام إدارة محلات الملابس والخياطة/);
  await expect(page).toHaveURL(/\/$/);
});

test('the comparison answers the searched question, and Seen\'s row is the pricing page\'s', async ({ page }) => {
  await page.goto('/blog/tailoring-software-saudi-2026-comparison');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^أفضل برنامج لمحل خياطة في السعودية/);
  const row = page.locator('tr', { hasText: 'منصة سين' });
  await expect(row).toContainText('999 ريال بالسنة');
  await expect(row).toContainText('14 يوم');
  await page.goto('/pricing');
  await expect(page.locator('section a[href="/blog/tailoring-software-saudi-2026-comparison"]').first()).toBeVisible();
  await expect(page.locator('section a[href="/blog/choosing-tailoring-software-12-questions"]').first()).toBeVisible();
  await page.goto('/tailoring-software-riyadh');
  await expect(page.locator('#faq summary', { hasText: 'ايش أفضل برنامج لمحل خياطة في الرياض؟' })).toBeVisible();
});
