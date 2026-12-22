import { expect, type Page } from '@playwright/test';
import { db } from './db';
import { TEST_PASSWORD } from './fixtures';

const unique = () => `${Date.now()}${Math.floor(Math.random() * 1000)}`;

/** A throw-away address for a shop of the local test database. */
export const trialEmail = (prefix: string) => `${prefix}-${unique()}@golden.test`;

/**
 * A new men's tailoring shop on the free plan, signed up from the sign-up screen; lands on
 * «الوصول السريع» with no setup and no PIN (seen-trial-skip-setup-task.md). Its own shop: nothing
 * of the seeded shops is touched. 38-trial-skip-setup checks the sign-up screen itself.
 */
export async function signUpTrial(page: Page, email: string, ownerName: string): Promise<{ id: string }> {
  await page.addInitScript(() => { try { localStorage.setItem('hasSeenOnboarding', 'true'); } catch { /* none */ } });
  await page.goto('/login?view=register&vertical=mens_tailoring');
  await page.getByLabel(/^الاسم الكامل/).fill(ownerName);
  await page.getByLabel(/^رقم الجوال/).fill(`05${unique().slice(-8)}`);
  await page.getByLabel(/^البريد الإلكتروني/).fill(email);
  await page.getByLabel(/^كلمة المرور/).first().fill(TEST_PASSWORD);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'إنشاء حساب' }).click();
  await expect(page).toHaveURL(/\/start$/, { timeout: 30_000 });
  const { data } = await db().from('tenants').select('id').eq('owner_email', email).single();
  return data!;
}

/** «دليل أول طلب» shows for a new shop on «الوصول السريع»; a path about something else skips it (seen-first-order-guide-task.md). */
export async function skipFirstOrderGuide(page: Page): Promise<void> {
  const guide = page.locator('[data-first-order-guide]');
  await expect(guide).toHaveAttribute('data-first-order-guide', 'new_order', { timeout: 20_000 });
  await guide.getByRole('button', { name: 'تخطي الدليل' }).click();
  await expect(guide).toHaveCount(0);
}
