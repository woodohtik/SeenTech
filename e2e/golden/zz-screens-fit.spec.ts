import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { test, type Page } from '@playwright/test';
import { signIn } from './helpers';
import { CUSTOMER } from './fixtures';

/**
 * seen-quick-start-and-no-scroll-order-task.md, phases 0 and 5: how tall the
 * order page is against the window (with two pieces), and
 * pictures of the three screens, the menus and «الطلبات» -- before and after.
 * Only on ci/** branches with GOLDEN_SCREENS=1 (artifact golden-screens/fit).
 */
test.skip(!process.env.GOLDEN_SCREENS, 'screens only with GOLDEN_SCREENS=1');

const OUT = path.join('golden-screens', 'fit');
const SIZES = [[1366, 657], [390, 750]] as const;
const ORDER_URL = `/orders/new?from=orders&customerId=${CUSTOMER.id}`;
const measures: Record<string, unknown> = {};

async function measure(page: Page, name: string) {
  await page.waitForTimeout(1200);
  measures[name] = await page.evaluate(() => ({
    scrollHeight: document.documentElement.scrollHeight, innerHeight, scrollWidth: document.documentElement.scrollWidth, innerWidth,
  }));
  mkdirSync(OUT, { recursive: true });
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
  await page.screenshot({ path: path.join(OUT, `${name}-whole.png`), fullPage: true });
}
const step = async (name: string, act: () => Promise<unknown>) => {
  try { await act(); } catch (e) { console.log(`[fit] ${name}: ${(e as Error).message.split('\n')[0]}`); }
};

for (const [width, height] of SIZES) {
  test(`the three screens at ${width}x${height}`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width, height });
    page.setDefaultTimeout(10_000);
    await signIn(page, 'owner');
    const size = `${width}x${height}`;
    await step('start', async () => { await page.goto('/', { waitUntil: 'domcontentloaded' }); await measure(page, `1-first-page-${size}`); });
    await step('home', async () => { await page.goto('/dashboard', { waitUntil: 'domcontentloaded' }); await measure(page, `2-home-${size}`); });
    await step('orders', async () => { await page.goto('/orders', { waitUntil: 'domcontentloaded' }); await measure(page, `3-orders-${size}`); });
    await step('order with two pieces', async () => {
      await page.goto(ORDER_URL, { waitUntil: 'domcontentloaded' });
      const add = page.getByRole('button', { name: 'تفصيل جديد' }).first();
      await add.click();
      await add.click();
      await measure(page, `4-order-two-pieces-${size}`);
    });
    // Under 900px the order is four tabs (seen-order-measure-inline-task.md): the measurements, the preferences, the payment.
    for (const [n, key] of [[5, 'measures'], [6, 'prefs'], [7, 'pay']] as const) {
      await step(`the order: ${key}`, async () => {
        const tab = page.locator(`[data-order-tabs] [data-tab="${key}"]`);
        if (!(await tab.count())) return;
        await tab.click();
        await measure(page, `${n}-order-${key}-${size}`);
      });
    }
    writeFileSync(path.join(OUT, `measures-${size}.json`), JSON.stringify(measures, null, 2));
    console.log(`[fit] ${JSON.stringify(measures)}`);
  });
}

test('the tailor\'s menu and first page', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1366, height: 657 });
  await signIn(page, 'tailor');
  await step('tailor', async () => { await page.goto('/', { waitUntil: 'domcontentloaded' }); await measure(page, '6-tailor-first-page-1366x657'); });
});
