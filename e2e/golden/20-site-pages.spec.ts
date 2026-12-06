import { expect, test } from '@playwright/test';
import { db } from './db';

// Golden path 20 (seen-seo-home-landing-pages-task.md, phases 2 and 4): the
// six static pages open at their Arabic addresses (typed, and percent-encoded
// as a search engine links them), each with one H1; a waiting page's
// «سجل اهتمامك» lands in public.leads and only then says so.
const PAGES = [
  ['/برنامج-محل-خياطة-رجالي', 'برنامج محل خياطة رجالي يمسك الطلب من المقاس لين التسليم'],
  ['/فاتورة-زاتكا-لمحل-الخياطة', 'فاتورة زاتكا لمحل الخياطة من نفس طلب الثوب'],
  ['/برنامج-خياط-الرياض', 'برنامج لمحلات الخياطة في الرياض، ونجهزه في محلك'],
  ['/برنامج-خياط-جدة', 'برنامج لمحلات الخياطة في جدة، من شركة من جدة'],
  ['/نظام-مشغل-نسائي', 'نظام للمشاغل النسائية من سين: سجل اهتمامك'],
  ['/برنامج-ستائر-وتنجيد', 'برنامج لمحلات الستائر والتنجيد من سين: سجل اهتمامك'],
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
