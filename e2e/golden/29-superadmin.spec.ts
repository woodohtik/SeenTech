import { expect, test, type Page } from '@playwright/test';
import { SUPER_ADMIN } from './fixtures';
import { signInAs } from './helpers';

// Golden path 29 (seen-superadmin-audit-2026-12-10-task.md, phase 5): every page of the platform's
// admin opens for its super admin without an error in the console, with nothing made up or left in
// English ("Simulated", "INVALID DATE", "PLAN NAME"), and with nothing scrolling sideways -- the
// page or any box in it -- on a laptop (1366) and a phone (390). The golden admin has no two-step
// verification, so the red banner is there (mfa_required_from is a week away on a fresh database).
const PAGES = [
  '/admin/dashboard', '/admin/tailors', '/admin/licenses', '/admin/roles', '/admin/reports', '/admin/subscriptions',
  '/admin/leads', '/admin/withdrawals', '/admin/audit', '/admin/blog', '/admin/team', '/admin/system', '/admin/assistant-settings',
];
const MADE_UP = ['Simulated', 'INVALID DATE', 'Invalid Date', 'PLAN NAME', 'SaaS Management', 'SAAS MANAGEMENT', 'NaN'];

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
    test.setTimeout(240_000);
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
      await expect(page, path).toHaveURL(new RegExp(`${path}$`));
      await settled(page);
      const text = await page.locator('body').innerText();
      for (const word of MADE_UP) expect(text, `${path}: «${word}»`).not.toContain(word);
      expect(await sideways(page), `${path} at ${width}`).toEqual([]);
      if (path === '/admin/roles') expect(await rolesLayout(page), `/admin/roles at ${width}`).toEqual([]);
    }
    expect(errors).toEqual([]);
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
