import { expect, test, type Locator } from '@playwright/test';
import { signIn } from './helpers';

// Golden path 31 (seen-help-clips-task.md, phase 3; seen-help-clips-real-task.md §5): hovering «الطلبات» in the
// sidebar, or «إنشاء طلب جديد», opens its clip after 0.7 s: a recording of the screen that plays (its time goes
// on), with its line changing to the next step's; Esc closes it. A click on a section opens nothing.
// Real Chrome: the clips are H.264 (what every browser plays, Safari too), which Playwright's own Chromium cannot.

test.use({ viewport: { width: 1366, height: 768 }, channel: 'chrome' });

/** The clip plays: its time goes on, and its line moves to the next step (steps are 3 s at least: 8 s is room). */
async function plays(clip: Locator) {
  const video = clip.locator('video');
  await expect(video).toHaveCount(1);
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime), { timeout: 8_000 }).toBeGreaterThan(0.5);
  const line = clip.locator('[data-clip-cap]');
  await expect(line).not.toHaveText('', { timeout: 3_000 });
  const first = (await line.textContent()) ?? '';
  await expect.poll(async () => (await line.textContent()) ?? '', { timeout: 8_000 }).not.toBe(first);
}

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
  await plays(clip);

  await page.keyboard.press('Escape');
  await expect(clip).toHaveCount(0);
});

test('«طلب جديد»: its clip is the order page recorded, and it plays', async ({ page }) => {
  await signIn(page, 'owner');
  await page.goto('/orders');
  const button = page.locator('#tour-orders-new-btn');
  await expect(button).toBeVisible({ timeout: 20_000 });
  await page.mouse.move(700, 600);
  await button.hover();
  const clip = page.getByRole('dialog', { name: 'طلب جديد' });
  await expect(clip).toBeVisible({ timeout: 3_000 });
  await plays(clip);
  await page.keyboard.press('Escape');
  await expect(clip).toHaveCount(0);
});
