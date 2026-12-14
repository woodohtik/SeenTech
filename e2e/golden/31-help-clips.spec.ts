import { expect, test } from '@playwright/test';
import { signIn } from './helpers';

// Golden path 31 (seen-help-clips-task.md, phase 3): hovering «الطلبات» in the sidebar opens its clip after
// 0.7 s, its line changes to the next step's (it plays), and Esc closes it. A click on a section opens nothing.

test.use({ viewport: { width: 1366, height: 768 } });

test('the help clip on hover', async ({ page }) => {
  await signIn(page, 'owner');
  await page.goto('/orders');
  const section = page.locator('#tour-orders-nav');
  await expect(section).toBeVisible({ timeout: 20_000 });

  // A click is not a hover: going to a section opens no clip.
  await section.click();
  await page.waitForTimeout(1_200);
  await expect(page.getByRole('dialog', { name: 'الطلبات' })).toHaveCount(0);

  // Off it, then onto it: the clip.
  await page.mouse.move(700, 400);
  await section.hover();
  const clip = page.getByRole('dialog', { name: 'الطلبات' });
  await expect(clip).toBeVisible({ timeout: 3_000 });
  const line = clip.locator('[data-clip-cap]');
  await expect(line).not.toHaveText('', { timeout: 3_000 });
  const first = (await line.textContent()) ?? '';
  // A step lasts 2.5 s (timing.ts). Playwright looks at 0.1, 0.35, 0.85, 1.85, 2.85 s and then every
  // second, so 3 s left a busy runner a third of a second; 6 s is more than two whole steps.
  await expect.poll(async () => (await line.textContent()) ?? '', { timeout: 6_000 }).not.toBe(first);

  await page.keyboard.press('Escape');
  await expect(clip).toHaveCount(0);
});
