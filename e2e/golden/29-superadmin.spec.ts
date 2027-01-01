import { expect, test, type Page } from '@playwright/test';
import { NOPOS, SHOP, SUPER_ADMIN } from './fixtures';
import { signInAs } from './helpers';

// Golden path 29 (seen-superadmin-audit-2026-12-10-task.md, phase 5): every page of the platform's
// admin opens for its super admin without an error in the console, with nothing made up or left in
// English ("Simulated", "INVALID DATE", "PLAN NAME"), and with nothing scrolling sideways -- the
// page or any box in it -- on a laptop (1366) and a phone (390). The golden admin has no two-step
// verification, so the red banner is there (mfa_required_from is a week away on a fresh database).
const PAGES = [
  '/admin/dashboard', '/admin/tailors', '/admin/licenses', '/admin/roles', '/admin/reports', '/admin/subscriptions',
  '/admin/leads', '/admin/withdrawals', '/admin/audit', '/admin/blog', '/admin/team', '/admin/system', '/admin/assistant-settings',
  // The assistant centre's other tabs (seen-assistant-admin-task.md, phase 2): its tables must not scroll sideways at 390.
  ...['cost', 'voice', 'quality', 'shops', 'settings'].map((tab) => `/admin/assistant-settings?tab=${tab}`),
];
const MADE_UP = ['Simulated', 'INVALID DATE', 'Invalid Date', 'PLAN NAME', 'SaaS Management', 'SAAS MANAGEMENT', 'NaN'];

/**
 * Chromium at times drops a page's files as it opens (net::ERR_ABORTED, the server answered every one), and the
 * app loads the page again by itself (src/lib/chunkRecovery.ts): CI runs 52601881461 and 53054055144. One such
 * line in a whole walk is let by -- only because every page must then be on screen (`#saas-main` below). A file
 * that is really missing leaves the "updating" screen, and fails there.
 */
const DROPPED_FILE = /Failed to fetch dynamically imported module/;

async function settled(page: Page): Promise<void> {
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => undefined);
  await expect.poll(() => page.locator('#saas-main .animate-spin').count(), { timeout: 15_000 }).toBe(0);
}

/** The page, every box in it that scrolls sideways (wider than itself, with overflow-x auto or scroll), and every button that cuts its content. */
function sideways(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    if (document.documentElement.scrollWidth > window.innerWidth + 1) out.push(`page ${document.documentElement.scrollWidth} > ${window.innerWidth}`);
    for (const el of document.querySelectorAll<HTMLElement>('#saas-main, #saas-main *')) {
      // A row of chips that slides under the finger on a phone is meant to (the shop page's tabs).
      if (el.closest('[data-scroll-chips]')) continue;
      const x = getComputedStyle(el).overflowX;
      if ((x === 'auto' || x === 'scroll') && el.scrollWidth > el.clientWidth + 1) {
        out.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 60)} ${el.scrollWidth} > ${el.clientWidth}`);
      }
    }
    // A button that cuts what it holds (the role cards on /admin/roles were 723 inside 305, their tags cut off).
    for (const b of document.querySelectorAll<HTMLElement>('#saas-main button')) {
      if (b.clientWidth && b.scrollWidth > b.clientWidth + 1) out.push(`button «${b.innerText.replace(/\s+/g, ' ').slice(0, 30)}» ${b.scrollWidth} > ${b.clientWidth}`);
    }
    return out;
  });
}

/** /admin/roles: each role's name is whole (its tags wrap under it), and each header button is one line. */
function rolesLayout(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    for (const n of document.querySelectorAll<HTMLElement>('[data-role-name]')) {
      if (n.scrollWidth > n.clientWidth + 1) out.push(`name «${n.innerText}» ${n.scrollWidth} > ${n.clientWidth}`);
    }
    for (const b of document.querySelectorAll<HTMLElement>('[data-roles-actions] button')) {
      const lineHeight = parseFloat(getComputedStyle(b).lineHeight) || 20;
      const lines = Math.round((b.querySelector('span')?.getBoundingClientRect().height ?? 0) / lineHeight);
      if (lines > 1) out.push(`button «${b.innerText.replace(/\s+/g, ' ')}» on ${lines} lines`);
    }
    if (!document.querySelector('[data-role-name]')) out.push('no role names');
    return out;
  });
}

for (const [width, height] of [[1366, 768], [390, 844]] as const) {
  test(`the platform's pages at ${width}px: no console error, nothing made up, nothing sideways`, async ({ page }) => {
    test.setTimeout(360_000);
    const errors: string[] = [];
    // A refused request shows as "Failed to load resource"; the page's own errors are what count here.
    page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(`${page.url()}: ${m.text()}`); });
    page.on('pageerror', (e) => errors.push(`${page.url()}: ${e.message}`));
    await page.setViewportSize({ width, height });
    await signInAs(page, SUPER_ADMIN.email);
    await expect(page).toHaveURL(/\/admin\//);
    await expect(page.locator('[data-mfa-banner]')).toBeVisible();

    for (const path of PAGES) {
      await page.goto(path);
      await expect(page, path).toHaveURL(new RegExp(`${path.replace('?', '\\?')}$`));
      await settled(page);
      await expect(page.locator('#saas-main'), `${path} is on screen`).toBeVisible();
      const text = await page.locator('body').innerText();
      for (const word of MADE_UP) expect(text, `${path}: «${word}»`).not.toContain(word);
      expect(await sideways(page), `${path} at ${width}`).toEqual([]);
      if (path === '/admin/roles') expect(await rolesLayout(page), `/admin/roles at ${width}`).toEqual([]);
    }
    const dropped = errors.filter((e) => DROPPED_FILE.test(e));
    expect(dropped.length, dropped.join('\n')).toBeLessThanOrEqual(1);
    expect(errors.filter((e) => !DROPPED_FILE.test(e))).toEqual([]);
  });
}

test('«طلبات الزوار» is its own page, and «طلبات الاشتراك» has its title', async ({ page }) => {
  await signInAs(page, SUPER_ADMIN.email);
  await page.goto('/admin/subscriptions');
  await expect(page.getByRole('heading', { level: 2, name: 'طلبات الاشتراك' })).toBeVisible();
  await expect(page.locator('[data-testid="admin-leads-new"]')).toHaveCount(0);
  await page.getByRole('link', { name: 'طلبات الزوار' }).click();
  await expect(page).toHaveURL(/\/admin\/leads$/);
  await expect(page.getByRole('heading', { level: 2, name: 'طلبات الزوار' })).toBeVisible();
  await expect(page.locator('[data-testid="admin-leads-new"]')).toBeVisible();
});

// seen-admin-tenant-page-task.md, phase 3: a shop is a page now, not a window.
const TABS = ['نظرة عامة', 'التحليلات', 'النشاط', 'الاشتراك والمدفوعات', 'الفريق والفروع', 'الدعم', 'البيانات'];

for (const [width, height] of [[1366, 768], [390, 844]] as const) {
  test(`a shop's page at ${width}px: seven tabs, nothing made up, nothing sideways`, async ({ page }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(`${page.url()}: ${m.text()}`); });
    page.on('pageerror', (e) => errors.push(`${page.url()}: ${e.message}`));
    await page.setViewportSize({ width, height });
    await signInAs(page, SUPER_ADMIN.email);
    await page.goto(`/admin/tailors/${SHOP.tenantId}`);
    await expect(page.getByRole('heading', { level: 2, name: SHOP.name })).toBeVisible();
    for (const name of TABS) {
      await page.getByRole('tab', { name }).click();
      await expect(page.getByRole('tab', { name })).toHaveAttribute('aria-selected', 'true');
      await settled(page);
      await expect(page.locator('[data-tenant-page] .animate-pulse')).toHaveCount(0, { timeout: 15_000 });
      const text = await page.locator('#saas-main').innerText();
      for (const word of MADE_UP) expect(text, `${name}: «${word}»`).not.toContain(word);
      expect(text, `${name}: a customer's name`).not.toContain('عميل الاختبار');
      expect(await sideways(page), `${name} at ${width}`).toEqual([]);
    }
    expect(errors).toEqual([]);
  });
}

test('a shop opens as a page, its phone is edited, the edit is in «النشاط», and back finds the same search', async ({ page }) => {
  test.setTimeout(120_000);
  await signInAs(page, SUPER_ADMIN.email);
  // The golden shops are test shops: the list shows them with test=1.
  await page.goto(`/admin/tailors?test=1&q=${encodeURIComponent(NOPOS.name)}`);
  // The list draws each shop twice (the table, and the phone's card): only the one on screen counts.
  const link = page.locator('[data-shop-link]:visible').filter({ hasText: NOPOS.name });
  await expect(link).toHaveAttribute('href', `/admin/tailors/${NOPOS.tenantId}`);
  await link.click();
  await expect(page).toHaveURL(new RegExp(`/admin/tailors/${NOPOS.tenantId}$`));
  for (const name of TABS) {
    await page.getByRole('tab', { name }).click();
    await expect(page.locator('#tenant-panel')).toBeVisible();
  }
  await expect(page).toHaveURL(/tab=data/);

  const phone = `05${String(Date.now()).slice(-8)}`;
  const field = page.locator('[data-field="phone"]');
  await field.getByRole('button', { name: /تعديل/ }).click();
  await field.getByLabel('الجوال').fill(phone);
  await field.getByRole('button', { name: 'حفظ' }).click();
  await expect(field.getByText(phone)).toBeVisible();

  await page.getByRole('tab', { name: 'النشاط' }).click();
  const line = page.locator('[data-timeline] li').filter({ hasText: 'تعديل بيانات المحل' }).first();
  await expect(line).toContainText(SUPER_ADMIN.name);
  await expect(line).toContainText(phone);

  await page.getByRole('navigation', { name: 'مسار التنقل' }).getByRole('link', { name: 'إدارة المشتركين' }).click();
  await expect(page).toHaveURL(/\/admin\/tailors\?/);
  expect(new URL(page.url()).searchParams.get('q')).toBe(NOPOS.name);
  await expect(page.locator('[data-shop-link]:visible').filter({ hasText: NOPOS.name })).toHaveCount(1);
});

test('the old analytics link opens the page\'s analytics tab', async ({ page }) => {
  await signInAs(page, SUPER_ADMIN.email);
  await page.goto(`/admin/tailors/${SHOP.tenantId}/analytics`);
  await expect(page).toHaveURL(new RegExp(`/admin/tailors/${SHOP.tenantId}\\?tab=analytics$`));
  await expect(page.getByRole('tab', { name: 'التحليلات' })).toHaveAttribute('aria-selected', 'true');
});
