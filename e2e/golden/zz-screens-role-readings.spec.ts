import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { test, type Page } from '@playwright/test';
import { signIn } from './helpers';
import type { STAFF } from './fixtures';

/**
 * Not a check: seen-role-readings-gaps-task.md, phases 0 and 3 -- each job's
 * «الرئيسية», the tailor's orders and customers, and the report tabs that
 * take what leaves the owner's page (Q2), at 390, 1280 and 1700, of the test
 * shop (no real data). The same file run on the code before and after gives
 * the two sets. Only on ci/** branches with GOLDEN_SCREENS=1 (artifact
 * golden-screens, folder role-readings/<commit>).
 */
test.skip(!process.env.GOLDEN_SCREENS, 'screens only with GOLDEN_SCREENS=1');

const OUT = path.join('golden-screens', 'role-readings', process.env.GOLDEN_SCREENS_LABEL || 'local');
const SIZES = [[390, 844], [1280, 800], [1700, 950]] as const;

const settle = (page: Page, ms = 1500) => page.waitForTimeout(ms);
// Not "networkidle": the app keeps live connections open, so it never settles.
const go = async (page: Page, url: string) => { await page.goto(url, { waitUntil: 'domcontentloaded' }); await settle(page, 3000); };

async function shot(page: Page, size: string, name: string, act: () => Promise<unknown>) {
  try {
    await act();
    await settle(page, 1000);
    const dir = path.join(OUT, size);
    mkdirSync(dir, { recursive: true });
    await page.screenshot({ path: path.join(dir, `${name}.png`), fullPage: true });
  } catch (e) {
    console.log(`[role-readings] ${size} ${name}: ${(e as Error).message.split('\n')[0]}`);
  }
}

const tab = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).first().click();

type Who = keyof typeof STAFF;
const HOMES: Who[] = ['owner', 'manager', 'accountant', 'warehouse', 'cashier', 'tailor'];

for (const [w, h] of SIZES) {
  const size = `${w}`;
  for (const who of HOMES) {
    test(`${who} at ${w}`, async ({ page }) => {
      test.setTimeout(240_000);
      await page.setViewportSize({ width: w, height: h });
      page.setDefaultTimeout(8_000);
      page.setDefaultNavigationTimeout(20_000);
      await signIn(page, who);
      await shot(page, size, `${who}-01-start`, () => settle(page, 2500));
      await shot(page, size, `${who}-02-dashboard`, () => go(page, '/dashboard'));
      if (who === 'tailor') {
        await shot(page, size, 'tailor-03-orders', () => go(page, '/orders'));
        await shot(page, size, 'tailor-04-customers', () => go(page, '/customers'));
      }
      if (who === 'owner' && w === 1280) {
        await shot(page, size, 'owner-05-reports-customers', async () => { await go(page, '/reports'); await tab(page, 'الموظفين والعملاء'); });
        await shot(page, size, 'owner-06-reports-orders', () => tab(page, 'تقارير الطلبات'));
        await shot(page, size, 'owner-07-reports-inventory', () => tab(page, 'تقارير المخزون'));
        await shot(page, size, 'owner-08-reports-profit', () => tab(page, 'الأرباح والخسائر'));
      }
    });
  }
}
