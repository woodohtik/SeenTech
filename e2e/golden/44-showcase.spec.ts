import { expect, test, type Page, type Route } from '@playwright/test';
import { db } from './db';
import { chooseOrderCustomer, openNewOrder, openOrderDetails, orderTab, signInAs } from './helpers';
import { SHOWCASE } from './showcase/seedSql';
import { loadData } from '../../scripts/demo/showcase/plan';

// Golden path 44 (seen-showcase-shop-task.md, phase 5): the demo, on «سين للخياطة» as the script fills it
// (seed.ts runs `--profile showcase`'s own SQL on CI's throw-away database). At 1366 and 390: home, the orders and
// the hero order (133, three pieces), a new order for an old customer with the cloths' pictures in its list, the
// customers, the stock with its pictures and the two short cloths, the reports, Salem, and the customer's
// tracking page. On every page: nothing says it is a trial or a demo, no trial counter, no test-data tools.
// The shots go to golden-screens/showcase (CI's artifact); the founder's copy is docs/founder/showcase/.

// Each press waits 20 s at most, so a step that cannot happen says which one, not the test's whole time.
test.use({ actionTimeout: 20_000 });

const SHOTS = 'golden-screens/showcase';
const data = loadData();
const hero = data.orders.find((o) => o.n === 133)!;
const heroCustomer = data.customers[hero.customer].name;
const owner = SHOWCASE.people[0];
/** Words a customer must never read in this shop. */
const TRIAL_WORDS = /ديمو|تجريبي|تجريبية|تجربة|الفترة التجريبية|\bdemo\b/i;

/** The name where it is on screen (a page keeps a hidden copy for the other width's layout). */
const seen = (page: Page, text: string) => page.getByText(text).filter({ visible: true }).first();

async function looksReal(page: Page, where: string) {
  await expect(page.locator('html'), `${where}: the shop is «محل عرض»`).toHaveClass(/seen-showcase/);
  await expect(page.locator('html'), `${where}: no test-data tools`).not.toHaveClass(/seen-test-tools/);
  await expect(page.locator('[data-test-tool]:visible'), `${where}: no test-data tool shown`).toHaveCount(0);
  const text = await page.locator('body').innerText();
  expect(text.match(TRIAL_WORDS)?.[0] ?? null, `${where}: nothing says trial or demo`).toBeNull();
}

async function shot(page: Page, label: string, n: number, name: string) {
  // The app keeps a live connection open, so the network is never idle: a short, bounded settle instead.
  await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => { /* still talking: take it as it is */ });
  await page.screenshot({ path: `${SHOTS}/${label}-${String(n).padStart(2, '0')}-${name}.png`, fullPage: label === 'desktop' });
}

/** Salem in CI: the assistant has no provider here, so its status is drawn (as 41-salem-chat does). */
async function drawSalem(page: Page) {
  const status = { isEnabled: true, remaining: 30, dailyLimit: 30, optedIn: true, canOptIn: true, provider: 'openai' };
  await page.route('**/api/assistant-settings/status', (route: Route) => route.fulfill({ json: status }));
  await page.route('**/api/assistant/conversations**', (route: Route) => route.fulfill({ json: { conversations: [] } }));
}

for (const [label, width, height] of [['desktop', 1366, 768], ['phone', 390, 844]] as const) {
  test(`${label}: the showcase shop, as a customer sees it`, async ({ browser }) => {
    test.setTimeout(300_000);
    const phone = label === 'phone';
    const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
    await drawSalem(page);
    await signInAs(page, owner.email);

    // 1. Home: the day's numbers, no trial counter, no «مبروك», no guide.
    await page.goto('/');
    await expect(page.getByRole('navigation').first()).toBeVisible({ timeout: 30_000 });
    await looksReal(page, 'home');
    await shot(page, label, 1, 'home');

    // 2. The orders, and the hero order: three pieces of two cloths.
    await page.goto('/orders');
    await expect(seen(page, heroCustomer)).toBeVisible({ timeout: 30_000 });
    await looksReal(page, 'orders');
    await shot(page, label, 2, 'orders');
    await openOrderDetails(page, 133, heroCustomer);
    await expect(seen(page, heroCustomer)).toBeVisible({ timeout: 20_000 });
    await looksReal(page, 'order 133');
    await shot(page, label, 3, 'order-133');

    // 3. A new order for the same customer: their measurements are kept; the cloths with their pictures.
    await page.goto('/orders');
    await openNewOrder(page);
    const form = await chooseOrderCustomer(page, heroCustomer);
    await orderTab(form, 'pieces');
    // Over 10 cloths the list is a search box (SmartSelect's combobox): opened as a person does, the arrow key.
    const fabricField = form.getByPlaceholder('اختر قماش...').first();
    await fabricField.click();
    if (!(await page.getByRole('option').first().isVisible())) await fabricField.press('ArrowDown');
    const pictured = page.getByRole('option').locator('img[src*="/assets/showcase/"]');
    await expect(pictured.first()).toBeVisible({ timeout: 20_000 });
    expect(await pictured.count(), 'the cloths have their pictures in the order').toBeGreaterThanOrEqual(10);
    await looksReal(page, 'new order');
    await shot(page, label, 4, 'new-order-fabrics');
    await page.keyboard.press('Escape');

    // 4. The customers.
    // 20 to a page (48 in all): the page shows the shop's own customers, whichever come first.
    await page.goto('/customers');
    const anyCustomer = new RegExp(data.customers.map((c) => c.name).join('|'));
    await expect(page.getByText(anyCustomer).filter({ visible: true }).first()).toBeVisible({ timeout: 30_000 });
    await looksReal(page, 'customers');
    await shot(page, label, 5, 'customers');

    // 5. The stock: the cloths (with their pictures on a wide screen -- the phone's list, InventoryMobile.tsx,
    // draws no pictures), and the two under their minimum.
    await page.goto('/inventory');
    if (phone) {
      const anyCloth = new RegExp(data.fabrics.map((f) => f.name).join('|'));
      await expect(page.getByText(anyCloth).filter({ visible: true }).first()).toBeVisible({ timeout: 30_000 });
    } else {
      await expect(page.locator('img[src*="/assets/showcase/"]').filter({ visible: true }).first()).toBeVisible({ timeout: 30_000 });
    }
    await looksReal(page, 'inventory');
    await shot(page, label, 6, 'inventory');

    // 6. The reports.
    await page.goto('/reports');
    await expect(page.getByRole('navigation').first()).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(1500);
    await looksReal(page, 'reports');
    await shot(page, label, 7, 'reports');

    // 7. Salem opens with the owner's welcome.
    await page.goto('/orders');
    const launcher = phone
      ? page.locator('[data-mobile-topbar]').getByRole('button', { name: 'اسأل سالم' })
      : page.getByRole('button', { name: 'اسأل سالم' });
    await launcher.click({ timeout: 20_000 });
    await expect(page.getByRole('dialog', { name: 'سالم' })).toBeVisible();
    await shot(page, label, 8, 'salem');
    await page.keyboard.press('Escape');

    // 8. The hero order's tracking page, as the customer opens it on their phone.
    const { data: row } = await db().from('orders').select('tracking_token').eq('tenant_id', SHOWCASE.tenantId).eq('order_number', 133).single();
    expect(row?.tracking_token, 'the hero order has a tracking link').toBeTruthy();
    const customer = await (await browser.newContext({ viewport: { width, height } })).newPage();
    await customer.goto(`/track/${row!.tracking_token}`);
    await expect(customer.getByText(SHOWCASE.name).first()).toBeVisible({ timeout: 30_000 });
    expect((await customer.locator('body').innerText()).match(TRIAL_WORDS)?.[0] ?? null, 'tracking: nothing says trial or demo').toBeNull();
    await shot(customer, label, 9, 'tracking');
  });
}

test('an ordinary test shop keeps its test-data tools', async ({ page }) => {
  // «محل الاختبار الآلي» is is_test and not «محل عرض»: the tools are there, as before.
  await signInAs(page, 'owner@golden.test');
  await page.goto('/orders');
  await expect(page.locator('html')).toHaveClass(/seen-test-tools/, { timeout: 30_000 });
  await expect(page.locator('html')).not.toHaveClass(/seen-showcase/);
});
