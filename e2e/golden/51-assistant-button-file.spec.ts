import { expect, test } from '@playwright/test';
import { signIn } from './helpers';

// Golden 11 failed by chance on 1 January 2027: the assistant button's file was
// dropped, the whole page loaded again by itself, and the «جديد» window closed.
// A missing file of that button must never touch the page.
test.use({ viewport: { width: 820, height: 1180 }, serviceWorkers: 'block' });

test('the assistant button\'s file is dropped: the page stays and «جديد» stays open', async ({ page }) => {
  await signIn(page, 'owner');
  let dropped = 0;
  await page.route(/\/assets\/SeenAIFab-[^/]*\.js(\?.*)?$/, (route) => {
    dropped += 1;
    return dropped === 1 ? route.abort() : route.continue();
  });
  let loads = 0;
  page.on('domcontentloaded', () => { loads += 1; });
  await page.goto('/orders');
  await expect.poll(() => dropped, { timeout: 20_000 }).toBeGreaterThan(0);
  await page.getByRole('navigation', { name: 'التنقل' }).getByRole('button', { name: 'جديد' }).click({ timeout: 20_000 });
  const sheet = page.getByRole('dialog', { name: 'جديد' });
  // Its own box is empty (the window inside it is fixed): its button is what the user sees.
  const order = sheet.getByRole('button', { name: /طلب جديد/ });
  await expect(order).toBeVisible();
  // The button asks for its file again by itself, 3 s later.
  await expect.poll(() => dropped, { timeout: 15_000 }).toBeGreaterThan(1);
  await expect(order).toBeVisible();
  expect(loads, 'the page loaded once').toBe(1);
});
