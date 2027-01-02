import { expect, test, type Page } from '@playwright/test';
import { signIn } from './helpers';

// seen-mobile-first-task.md, the tablet (the decision of 15 December):
//   - under 640px, a phone: one column, and windows are sheets from the bottom;
//   - 640 to 1023, a tablet upright: the phone's shell, the cards two by two, a window in the middle at 560px;
//   - 1024 and over, on its side and the desktop: the desktop's shell, and nothing scrolls sideways.
// Measured on the staff list: the seeded shop has six people, so there are always two cards to compare.

const cards = (page: Page) => page.locator('[role="list"] [data-list-card]');
const bar = (page: Page) => page.getByRole('navigation', { name: 'التنقل' });

async function firstTwoCards(page: Page) {
  await page.goto('/settings?tab=staff');
  await expect(cards(page).nth(1)).toBeVisible({ timeout: 20_000 });
  const a = (await cards(page).nth(0).boundingBox())!;
  const b = (await cards(page).nth(1).boundingBox())!;
  return { a, b };
}

async function openCreate(page: Page) {
  await bar(page).getByRole('button', { name: 'جديد' }).click();
  const panel = page.locator('[data-sheet]');
  await expect(panel).toBeVisible();
  return panel;
}

test('a tablet upright (820): the phone\'s bars, the cards two by two, a window in the middle at 560px', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await signIn(page, 'owner');
  const { a, b } = await firstTwoCards(page);
  expect(Math.abs(a.y - b.y), 'the first two cards on one line').toBeLessThan(2);
  expect(Math.abs(a.x - b.x), 'side by side').toBeGreaterThan(200);
  await expect(bar(page)).toBeVisible();

  const panel = await openCreate(page);
  await expect(async () => {
    const box = (await panel.boundingBox())!;
    expect(box.width, '560px wide').toBeLessThanOrEqual(561);
    expect(box.width).toBeGreaterThan(500);
    expect(Math.abs(box.x + box.width / 2 - 410), 'in the middle across').toBeLessThan(2);
    expect(1180 - (box.y + box.height), 'not docked at the bottom').toBeGreaterThan(24);
  }).toPass({ timeout: 5000 });
});

test('a phone (390): one column, and the window is a sheet from the bottom', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, 'owner');
  const { a, b } = await firstTwoCards(page);
  expect(b.y, 'one under the other').toBeGreaterThanOrEqual(a.y + a.height - 1);

  const panel = await openCreate(page);
  await expect(async () => {
    const box = (await panel.boundingBox())!;
    expect(box.width, 'the screen\'s width').toBeGreaterThan(380);
    expect(Math.abs(844 - (box.y + box.height)), 'on the bottom edge').toBeLessThan(2);
  }).toPass({ timeout: 5000 });
});

test('a tablet on its side (1024): the desktop\'s shell, nothing scrolls sideways', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await signIn(page, 'owner');
  for (const path of ['/orders', '/customers', '/settings?tab=staff']) {
    await page.goto(path);
    await expect(page.locator('main')).toBeVisible({ timeout: 20_000 });
    await expect(bar(page), `${path}: no bottom bar`).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), { message: `${path}: no sideways scroll` }).toBeLessThanOrEqual(0);
  }
});

// Golden 11's failure of 1 January 2027: pressed while «جديد» is still opening, its clear layer stayed over the order.
test('«طلب جديد» pressed while «جديد» is still opening: the order is free to press', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await signIn(page, 'owner');
  for (const wait of [60, 120, 180, 240, 60, 180]) {
    await page.goto('/orders');
    await bar(page).getByRole('button', { name: 'جديد' }).waitFor({ timeout: 20_000 });
    await page.evaluate(async (ms) => {
      const named = (root: ParentNode, name: string) => Array.from(root.querySelectorAll('button')).find((b) => (b.getAttribute('aria-label') || b.textContent || '').trim() === name)!;
      named(document.querySelector('nav[aria-label="التنقل"]')!, 'جديد').click();
      let sheet = document.querySelector('[data-sheet]');
      while (!sheet) { await new Promise((r) => requestAnimationFrame(r)); sheet = document.querySelector('[data-sheet]'); }
      await new Promise((r) => setTimeout(r, ms));
      named(sheet, 'طلب جديد').click();
    }, wait);
    await expect(page.getByRole('region', { name: 'إنشاء طلب جديد' })).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('[data-sheet]'), `pressed after ${wait}ms`).toHaveCount(0, { timeout: 3_000 });
  }
});
