import { test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { signInAs } from './helpers';
import { VERTICAL_SHOPS } from './verticals/shops';

/**
 * Not a check: screenshots of each new vertical's screens
 * (seen-open-verticals-task.md, phase 5: «لقطات على 400 و820 و1280»), of the
 * CI test shops (no real data). Run only with GOLDEN_SCREENS=1, in the same
 * step and artifact as zz-screens (golden-screens/<label>/verticals/...).
 */
test.skip(!process.env.GOLDEN_SCREENS, 'screens only with GOLDEN_SCREENS=1');

const LABEL = process.env.GOLDEN_SCREENS_LABEL || 'screens';
const OUT = path.join('golden-screens', LABEL, 'verticals');
const WIDTHS = [400, 820, 1280] as const;
const HEIGHT: Record<number, number> = { 400: 860, 820: 1180, 1280: 800 };

const go = async (page: Page, url: string) => { await page.goto(url, { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(2500); };

async function shot(page: Page, dir: string, name: string, act?: () => Promise<unknown>) {
  try {
    if (act) await act();
    await page.waitForTimeout(1200);
    mkdirSync(dir, { recursive: true });
    await page.screenshot({ path: path.join(dir, `${name}.png`), fullPage: true });
    writeFileSync(path.join(dir, `${name}.yml`), await page.locator('body').ariaSnapshot().catch(() => ''));
  } catch (e) {
    console.log(`[screens] ${dir} ${name}: ${(e as Error).message.split('\n')[0]}`);
  }
}

for (const shop of VERTICAL_SHOPS) {
  for (const width of WIDTHS) {
    test(`${shop.vertical} screens at ${width}`, async ({ page }) => {
      test.setTimeout(300_000);
      await page.setViewportSize({ width, height: HEIGHT[width] });
      page.setDefaultTimeout(8_000);
      page.setDefaultNavigationTimeout(20_000);
      await signInAs(page, shop.ownerEmail);
      const dir = path.join(OUT, shop.vertical, String(width));

      await shot(page, dir, '01-dashboard', () => go(page, '/dashboard'));
      await shot(page, dir, '02-inventory', () => go(page, '/inventory'));
      await shot(page, dir, '03-settings', () => go(page, '/settings'));
      if (shop.order) {
        await shot(page, dir, '04-orders', () => go(page, '/orders'));
        await shot(page, dir, '05a-new-order-pick', () => page.getByText('إنشاء طلب جديد').first().click());
        await shot(page, dir, '05-new-order', () => page.getByRole('button', { name: /^اختيار / }).first().click());
        await page.keyboard.press('Escape').catch(() => {});
        await shot(page, dir, '06-order-details', async () => {
          await go(page, '/orders');
          // A delivered order sits in the completed tab.
          if (!(await page.getByRole('button', { name: 'التفاصيل' }).first().isVisible().catch(() => false))) {
            await page.getByRole('button', { name: 'المنتهية', exact: true }).first().click();
          }
          await page.getByRole('button', { name: 'التفاصيل' }).first().click();
        });
        await page.keyboard.press('Escape').catch(() => {});
      }
      if (shop.vertical === 'furniture' || shop.vertical === 'specialty_clothing') {
        await shot(page, dir, '07-quotes', () => go(page, '/quotes'));
        await shot(page, dir, '08-new-quote', () => page.getByRole('button', { name: 'عرض سعر جديد' }).first().click());
      }
      await shot(page, dir, '09-pos', () => go(page, '/sales'));
    });
  }
}
