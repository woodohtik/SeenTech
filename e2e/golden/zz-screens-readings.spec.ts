import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { test, type Page } from '@playwright/test';
import { signIn } from './helpers';
import { SHOP, STAFF } from './fixtures';
import { db } from './db';

/**
 * Not a check: seen-readings-design-task.md, phase 4 -- each job's «الرئيسية»
 * and every reports tab at 1366 and 390, of the test shop (no real data), with
 * two closings of the cashier's: short 60 and over 60. The same file run on
 * the code before and after gives the two sets. Only on ci/** branches with
 * GOLDEN_SCREENS=1 (artifact golden-screens, folder readings/<label>).
 */
test.skip(!process.env.GOLDEN_SCREENS, 'screens only with GOLDEN_SCREENS=1');

const OUT = path.join('golden-screens', 'readings', process.env.GOLDEN_SCREENS_LABEL || 'local');
const SIZES = [[1366, 768], [390, 844]] as const;
const TABS = ['general', 'financial', 'profit_loss', 'orders', 'inventory', 'staff', 'suppliers_purchases', 'vat', 'zreports', 'tailor_commissions'];
const HOMES: Array<{ who: keyof typeof STAFF; url: string }> = [
  { who: 'owner', url: '/dashboard' }, { who: 'manager', url: '/dashboard' }, { who: 'accountant', url: '/dashboard' },
  { who: 'warehouse', url: '/dashboard' }, { who: 'cashier', url: '/orders' },
];

// Two closed shifts in the last days: a shortage and an overage of 60 (Q1).
const CLOSINGS = [
  { id: '5e000000-0000-4000-8000-00000000c601', days: 2, discrepancy: -60 },
  { id: '5e000000-0000-4000-8000-00000000c602', days: 1, discrepancy: 60 },
];

test.beforeAll(async () => {
  const day = (n: number, h: number) => new Date(Date.now() - n * 86_400_000 + h * 3_600_000).toISOString();
  const rows = CLOSINGS.map((c) => ({
    id: c.id, tenant_id: SHOP.tenantId, staff_id: STAFF.cashier.staffId, staff_name: STAFF.cashier.name,
    status: 'closed', start_time: day(c.days, -10), end_time: day(c.days, -1), discrepancy: c.discrepancy,
  }));
  const { error } = await db().from('shifts').upsert(rows);
  if (error) console.log(`[readings] the closings: ${JSON.stringify(error)}`);
});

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
    console.log(`[readings] ${size} ${name}: ${(e as Error).message.split('\n')[0]}`);
  }
}

for (const [w, h] of SIZES) {
  const size = String(w);
  for (const home of HOMES) {
    test(`${home.who}'s home at ${w}`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width: w, height: h });
      page.setDefaultTimeout(8_000);
      page.setDefaultNavigationTimeout(20_000);
      await signIn(page, home.who);
      await shot(page, size, `home-${home.who}`, () => go(page, home.url));
    });
  }
  test(`the reports tabs at ${w}`, async ({ page }) => {
    test.setTimeout(300_000);
    await page.setViewportSize({ width: w, height: h });
    page.setDefaultTimeout(8_000);
    page.setDefaultNavigationTimeout(20_000);
    await signIn(page, 'owner');
    await go(page, '/reports');
    for (const id of TABS) {
      await shot(page, size, `reports-${id}`, async () => {
        const b = page.locator(`#tab-btn-${id}`);
        if (!(await b.count())) throw new Error('no such tab here');
        await b.click();
      });
    }
  });
}
