import { expect, test, type Page } from '@playwright/test';
import { db } from './db';
import { SUPER_ADMIN } from './fixtures';
import { signIn, signInAs } from './helpers';

// Golden path 47 (seen-admin-mfa-back-task.md): «رجوع» on the platform's required two-step page goes back to
// the sign-in page and stays there, and opens no page of the console: not by typing /admin/dashboard, not by
// the browser's back. Another account signs in after it. The golden admin has no two-step verification, so with
// mfa_required_from in the past the console gives way to the setup page (MfaRequired); the date is put back after.
// The code's own page (TwoFactorChallenge) needs a TOTP factor: its button is the same component
// (MfaBackButton.test.tsx), on this device only (scope 'local').

let before: unknown;
test.beforeAll(async () => {
  const { data } = await db().from('saas_settings').select('value').eq('key', 'mfa_required_from').maybeSingle();
  before = data?.value;
  const { error } = await db().from('saas_settings').upsert({ key: 'mfa_required_from', value: '2026-01-01T00:00:00.000Z' });
  if (error) throw new Error(`mfa_required_from: ${error.message}`);
});
test.afterAll(async () => {
  if (before === undefined) await db().from('saas_settings').delete().eq('key', 'mfa_required_from');
  else await db().from('saas_settings').upsert({ key: 'mfa_required_from', value: before });
});

/** Not the console: no platform page, no two-step page -- the sign-in form. */
async function onSignIn(page: Page) {
  await expect(page).toHaveURL(/\/login/, { timeout: 20_000 });
  await expect(page.getByRole('button', { name: 'تسجيل الدخول' }).first()).toBeVisible();
  await expect(page.locator('#saas-main, [data-mfa-required]')).toHaveCount(0);
}

for (const [width, height] of [[1440, 900], [360, 780]] as const) {
  test(`«رجوع» at ${width}px: to the sign-in page, and no way into the console without the code`, async ({ page }) => {
    test.setTimeout(150_000);
    await page.setViewportSize({ width, height });
    await signInAs(page, SUPER_ADMIN.email);
    await expect(page.locator('[data-mfa-required]')).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('#saas-main')).toHaveCount(0);

    const back = page.getByRole('button', { name: 'رجوع لتسجيل الدخول' });
    await expect(back).toBeVisible();
    // Reached from the keyboard, at the start of the page, inside it.
    const box = (await back.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    await back.focus();
    await page.keyboard.press('Enter');

    await onSignIn(page);
    // It stays: the half-done sign-in is over, so /login does not send it back to the code's page.
    await page.waitForTimeout(2_500);
    await onSignIn(page);

    await page.goto('/admin/dashboard');
    await onSignIn(page);
    await page.goBack().catch(() => undefined);
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('#saas-main')).toHaveCount(0);
    await page.goto('/login');

    // Another account signs in after it.
    await signIn(page, 'owner');
    await expect(page).not.toHaveURL(/\/login|\/admin/);
  });
}
