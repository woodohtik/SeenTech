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
  ['/mens-tailoring-software', 'برنامج محل خياطة رجالي يمسك الطلب من المقاس لين التسليم'],
  ['/zatca-e-invoicing', 'فاتورة زاتكا لمحل الخياطة من نفس طلب الثوب'],
  ['/tailoring-software-riyadh', 'برنامج لمحلات الخياطة في الرياض، ونجهزه في محلك'],
  ['/tailoring-software-jeddah', 'برنامج لمحلات الخياطة في جدة، من شركة من جدة'],
  ['/womens-tailoring-software', 'نظام للمشاغل النسائية من سين: سجل اهتمامك'],
  ['/curtains-upholstery-software', 'برنامج لمحلات الستائر والتنجيد من سين: سجل اهتمامك'],
  // seen-aeo-ai-search-task.md, phase 2.
  ['/pricing', 'كم سعر سين لمحل الخياطة؟'],
  ['/about', 'عن سين'],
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
  const pricing = await (await request.get(encodeURI('/pricing'))).text();
  expect(pricing).toContain('999 ريال بالسنة');
  expect(pricing).toContain('"@type":"Offer"');
  const about = await (await request.get(encodeURI('/about'))).text();
  expect(about).toContain('شركة سين تكنولوجي');
  expect(about).toContain('"legalName":"شركة سين تكنولوجي"');
  const sitemap = await (await request.get('/sitemap.xml')).text();
  for (const path of ['/pricing', '/about']) expect(sitemap, path).toContain(`<loc>https://www.seentech.io${path}</loc>`);
});

test('a landing page: «ابدأ الآن» opens the sign-up screen, and the article box leads back to it', async ({ page }) => {
  await page.goto('/mens-tailoring-software');
  await expect(page.locator('a[data-track="cta_page"]')).toHaveAttribute('href', /\/login\?view=register$/);
  await page.goto('/blog/mens-thobe-measurements-guide');
  await page.locator('a[data-track="cluster_link"]').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(PAGES[0][1]);
});

test('a waiting page: the sign-up is saved with its city and kind of work, then the page says so', async ({ page }) => {
  const mobile = phone();
  sent.push(mobile);
  await page.goto('/womens-tailoring-software');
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

test('"/" without JavaScript: one H1 with the new text, the four sections, the questions, the price, the structured data', async ({ request }) => {
  const res = await request.get('/');
  expect(res.status()).toBe(200);
  const html = await res.text();
  expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
  // The old design's gradient is on the H1's last words; its text is whole.
  expect(html.match(/<h1>(.*?)<\/h1>/)![1].replace(/<[^>]+>/g, '')).toBe(HOME_H1);
  const h2 = [...html.matchAll(/<h2>(.*?)<\/h2>/g)].map((m) => m[1]);
  // seen-landing-restore-design-task.md: the SEO four in their order, and the four the old design brought back. Eight, no more.
  expect(h2).toEqual(['وين يضيع الشغل في محل الخياطة؟', 'ايش يسوي سين في محلك؟', 'الأنشطة التجارية التي نخدمها', 'مش مجرد نظام، مبني لمحلك', 'كيف نبدأ معك؟', 'كم سعر سين؟', 'بياناتك خط أحمر', 'أسئلة شائعة']);
  const questions = [...html.matchAll(/<details class="q"><summary>(.*?)<\/summary>/g)].map((m) => m[1]);
  expect(questions).toEqual(['هل سين مربوط بزاتكا؟', 'مين يجهز النظام في المحل؟', 'هل أقدر أجرب قبل ما أدفع؟', 'وين تشتغلون؟', 'هل بياناتي محفوظة؟', 'أنا ما أفهم بالأنظمة، صعب علي؟']);
  expect(html).toContain('السعر 999 ريال بالسنة لأول 10 محلات');
  for (const [address] of PAGES) expect(html, address).toContain(`href="${address}" data-page`);
  expect(html).toContain('<link rel="canonical" href="https://www.seentech.io/" />');
  const data = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
  expect(data.map((d) => d['@type'])).toEqual(['Organization', 'SoftwareApplication', 'FAQPage']);
  expect(data[2].mainEntity.map((q: { name: string }) => q.name)).toEqual(questions);
  for (const old of ['معتمد من زاتكا', 'على مدار الساعة', 'نسخ احتياطي', '24/7', 'متوافق مع PDPL', 'تشفير كامل', 'متوافق مع زاتكا', 'جاهز لزاتكا', 'seen.sa', 'سين لتقنية المعلومات', '<iframe']) expect(html).not.toContain(old);
});

test("a visitor: the home page shows without an iframe, stays through the app's start, and its links work", async ({ page }) => {
  await page.goto('/');
  const landing = page.locator('#seen-landing');
  await expect(landing.getByRole('heading', { level: 1 })).toHaveText(HOME_H1);
  // The app has started (the page has left #root for its place beside it) and it is still there.
  await expect(page.locator('body > #seen-landing')).toBeVisible();
  await expect(page.locator('iframe')).toHaveCount(0);
  // A link in the text is a real page; back, and the sign-up button is the app's own screen.
  await landing.locator('#solution .card h3 a[data-page]').first().click();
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
    const gift = page.locator('#seen-landing .sc-cta').getByRole('link', { name: 'برنامج الشركاء' });
    await expect(gift, `at ${width}`).toBeVisible();
    await expect(gift).toHaveText('');
    const box = (await gift.boundingBox())!;
    expect([Math.round(box.width), Math.round(box.height)], `at ${width}`).toEqual([44, 44]);
    // Beside «تسجيل الدخول», on its line.
    const signIn = (await page.locator('#seen-landing .sc-cta a[href="/login"]').boundingBox())!;
    expect(Math.abs(box.y + box.height / 2 - (signIn.y + signIn.height / 2)), `at ${width}`).toBeLessThan(2);
    expect(signIn.height, `at ${width}`).toBeGreaterThanOrEqual(44);
    await expect(page.locator('#seen-landing .sc-links a[href="/partner/login"]')).toHaveCount(0);
    await expect(page.locator('#seen-landing footer a[href="/partner/login"]')).toHaveText('برنامج الشركاء');
  }
  await page.locator('#seen-landing .sc-cta').getByRole('link', { name: 'برنامج الشركاء' }).click();
  await expect(page).toHaveURL(/\/partner\/login/);
});

// seen-landing-restore-design-task.md, phases 3 and 4: the old design's
// sections, readable without JavaScript, and what the task asked on top.
test('the old design is back: its sections in order at three widths, with no sideways scroll and nothing left hidden', async ({ page }) => {
  for (const width of [390, 820, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    const landing = page.locator('#seen-landing');
    await expect(landing.locator('main > *').evaluateAll((els) => els.map((el) => el.id || el.className)))
      .resolves.toEqual(['top', 'statbar', 'problem', 'solution', 'midcta', 'industries', 'why', 'how', 'pricing', 'security', 'demo', 'faq']);
    await expect(landing.locator('.statcell')).toHaveCount(4);
    await expect(landing.locator('#industries .icard')).toHaveCount(5);
    await expect(landing.locator('#why .f')).toHaveCount(6);
    await expect(landing.locator('#pricing .amount')).toHaveText('999 ريال بالسنة');
    // Walked to its end, every block has faded in: none stays hidden.
    await page.evaluate(async () => { for (let y = 0; y <= document.documentElement.scrollHeight; y += 500) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); } });
    await expect.poll(() => landing.locator('.reveal:not(.in)').count(), { message: `at ${width}` }).toBe(0);
    const size = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    expect(size[0], `sideways scroll at ${width}`).toBeLessThanOrEqual(size[1]);
    // The top bar's targets are 44px.
    const targets = width <= 980 ? ['[data-sc-burger]', '.sc-partner', '.sc-cta a[href="/login"]'] : ['.sc-links a >> nth=0', '.sc-partner', '.sc-cta a[href="/login"]'];
    for (const target of targets) expect((await landing.locator(target).boundingBox())!.height, `${target} at ${width}`).toBeGreaterThanOrEqual(44);
  }
});

test("a phone: the first kind of work is across, the other four in two columns, and the shop's screen is one column", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const cards = await page.locator('#seen-landing #industries .icard').evaluateAll((els) => els.map((el) => { const r = el.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width)]; }));
  expect(cards).toHaveLength(5);
  expect(cards[0][2]).toBeGreaterThan(300);
  expect(cards[1][1]).toBe(cards[2][1]);
  expect(cards[3][1]).toBe(cards[4][1]);
  expect(cards[1][1]).toBeGreaterThan(cards[0][1]);
  for (const card of cards.slice(1)) expect(card[2]).toBeLessThan(cards[0][2] / 2);
  // The shop's screen: its two halves one under the other, and all of it inside the page.
  const [left, right] = await page.locator('#seen-landing #dashboard .dm-grid > *').evaluateAll((els) => els.map((el) => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }; }));
  expect(right.top).toBeGreaterThanOrEqual(left.bottom);
  for (const part of await page.locator('#seen-landing #dashboard *').evaluateAll((els) => els.filter((el) => !el.classList.contains('dm-sweep')).map((el) => { const r = el.getBoundingClientRect(); return [r.left, r.right]; }))) {
    expect(part[0]).toBeGreaterThanOrEqual(0);
    expect(part[1]).toBeLessThanOrEqual(390);
  }
  await expect(page.locator('#seen-landing #dashboard')).toHaveAttribute('aria-hidden', 'true');
  // The menu button opens the sections' links (it is the app's script that opens it: wait for it to have started).
  await expect(page.locator('body > #seen-landing [data-hero-video-toggle]')).toBeVisible();
  await page.locator('#seen-landing [data-sc-burger]').click();
  await page.locator('#seen-landing .sc-links a[href="#pricing"]').click();
  await expect(page.locator('#seen-landing #pricing h2')).toBeInViewport();
});

test('without JavaScript every word of the home page shows, and a kind of work\'s card is a real link', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/');
  const landing = page.locator('#seen-landing');
  await expect(landing.getByRole('heading', { level: 1 })).toHaveText(HOME_H1);
  expect(await landing.locator('.reveal').count()).toBeGreaterThan(12);
  expect(await landing.locator('.reveal').evaluateAll((els) => els.filter((el) => getComputedStyle(el).opacity !== '1' || getComputedStyle(el).transform !== 'none').length)).toBe(0);
  for (const text of ['من الفوضى إلى الوضوح', 'ورقة المقاس تتبدل', 'مقاسات محفوظة لكل زبون', 'الأنشطة التجارية التي نخدمها', 'مبني بالشراكة معك', 'نتابع معك', 'بدون رسوم تأسيس، والاشتراك ما يتجدد تلقائياً', 'صلاحيات لكل موظف', 'أنا ما أفهم بالأنظمة، صعب علي؟']) {
    await expect(landing.getByText(text, { exact: true }).first(), text).toBeVisible();
  }
  // The video has not started, so its button is not offered.
  await expect(landing.locator('[data-hero-video-toggle]')).toBeHidden();
  await landing.locator('#industries a.icard').nth(1).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(PAGES[4][1]);
  await context.close();
});

test("«تخطَّ إلى المحتوى» is the keyboard's first stop, and the video can be stopped by its button", async ({ page }) => {
  await page.goto('/');
  const landing = page.locator('body > #seen-landing');
  await expect(landing.getByRole('button', { name: 'إيقاف الفيديو' })).toBeVisible();
  await page.keyboard.press('Tab');
  const skip = landing.getByRole('link', { name: 'تخطَّ إلى المحتوى' });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect(landing.locator('main#main')).toBeFocused();
  const button = landing.getByRole('button', { name: 'إيقاف الفيديو' });
  const box = (await button.boundingBox())!;
  expect([Math.round(box.width), Math.round(box.height)]).toEqual([44, 44]);
  await button.click();
  await expect(landing.getByRole('button', { name: 'تشغيل الفيديو' })).toBeVisible();
  expect(await landing.locator('video').evaluate((v: HTMLVideoElement) => v.paused)).toBe(true);
  await landing.getByRole('button', { name: 'تشغيل الفيديو' }).click();
  await expect(landing.getByRole('button', { name: 'إيقاف الفيديو' })).toBeVisible();
});

test("«شوف كيف يشتغل» brings the shop's screen under the top bar's edge, not behind it", async ({ page }) => {
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    const landing = page.locator('body > #seen-landing');
    await landing.locator('.hero a[href="#dashboard"]').click();
    const gap = async () => {
      const [bar, screen] = await Promise.all([landing.locator('header').boundingBox(), landing.locator('#dashboard').boundingBox()]);
      return Math.round(screen!.y - (bar!.y + bar!.height));
    };
    // It stops with all of the screen's top showing, a little under the bar.
    await expect.poll(gap, { message: `at ${width}`, timeout: 10_000 }).toBeLessThanOrEqual(60);
    await page.waitForTimeout(1200);
    expect(await gap(), `at ${width}`).toBeGreaterThanOrEqual(8);
  }
});

test('less motion asked for: no video, no button for it, and no block waits to fade in', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto('/');
  const landing = page.locator('body > #seen-landing');
  await expect(landing).toBeVisible();
  await expect(landing.locator('[data-hero-video-toggle]')).toBeHidden();
  await expect(landing.locator('video')).toBeHidden();
  await expect(landing).not.toHaveClass(/reveal-on/);
  await context.close();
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
