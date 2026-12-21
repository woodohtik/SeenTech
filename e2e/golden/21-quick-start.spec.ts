import { expect, test, type Page } from '@playwright/test';
import { db } from './db';
import { CUSTOMER, SHOP, STAFF } from './fixtures';
import { FIT_SIZES, expectNoPageScroll } from './fitGuard';
import { signIn } from './helpers';

// seen-quick-start-and-no-scroll-order-task.md, phases 1 and 2: «الوصول السريع» is where the
// shop opens, a button and the logo come back to it, and «شغلي» is a tab inside «الطلبات».
const MINE = '0e000000-0000-4000-8000-0000000021d1';
// The shop's day, in its order (seen-home-order-login-polish-task.md, decision 1).
const TOOLS = ['new_order', 'deliver_order', 'today_orders', 'new_customer', 'quick_sale'];

async function noWorkForOwner() {
  const sb = db();
  await sb.from('orders').delete().eq('id', MINE);
  await sb.from('orders').update({ assigned_tailor_id: null }).eq('tenant_id', SHOP.tenantId).eq('assigned_tailor_id', STAFF.owner.staffId);
  await sb.from('staff').update({ can_cut: false }).eq('id', STAFF.owner.staffId);
}
test.beforeAll(noWorkForOwner);
test.afterAll(noWorkForOwner);

const tools = (page: Page) => page.locator('[data-testid="quick-start"] [data-tool]');
async function onStart(page: Page) {
  await expect(page).toHaveURL(/\/start$/, { timeout: 20_000 });
  await expect(tools(page).first()).toBeVisible({ timeout: 20_000 });
}

test('the owner opens on «الوصول السريع»: its tools by permission, not a section, not inside «الرئيسية»', async ({ page }) => {
  await signIn(page, 'owner');
  await page.goto('/');
  await onStart(page);
  expect(await tools(page).evaluateAll((els) => els.map((e) => e.getAttribute('data-tool')))).toEqual(TOOLS);
  await expect(page.getByRole('heading', { level: 2 }).first()).toContainText(/(صباح|مساء) الخير، صاحب/);
  // A button above the sections, not one of them.
  const nav = page.getByRole('navigation').first();
  await expect(nav.getByRole('link', { name: 'الوصول السريع' })).toHaveCount(0);
  await expect(page.getByTestId('quick-start-link-sidebar')).toHaveAttribute('aria-current', 'page');
  // The tools left «الرئيسية»; its cards stayed.
  await page.goto('/dashboard');
  await expect(page.locator('[data-referral-button]')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('home-quick-actions')).toHaveCount(0);
  await expect(page.locator('[data-tool]')).toHaveCount(0);
});

test('one press comes back to it from any page: the button, and the logo', async ({ page }) => {
  await signIn(page, 'owner');
  await page.goto('/orders');
  await expect(page.locator('#tour-orders-tabs')).toBeVisible({ timeout: 20_000 });
  await page.getByTestId('quick-start-link-sidebar').click();
  await onStart(page);
  await page.goto('/customers');
  await expect(page).toHaveURL(/\/customers$/);
  await page.getByTestId('sidebar-logo').click();
  await onStart(page);
});

// On a phone the quick start's place is the bottom bar's «جديد» (seen-mobile-first-task.md, ق3: «زر + ياخذ دوره»):
// always there, 44px, and its sheet starts a new order.
test('on a phone: «جديد» in the bottom bar, always there', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 750 });
  await signIn(page, 'owner');
  await page.goto('/orders');
  const plus = page.getByRole('navigation', { name: 'التنقل' }).getByRole('button', { name: 'جديد' });
  await expect(plus).toBeVisible({ timeout: 20_000 });
  const box = (await plus.boundingBox())!;
  expect(Math.min(box.width, box.height), 'a 44px target').toBeGreaterThanOrEqual(44);
  await plus.click();
  await page.getByRole('dialog', { name: 'جديد' }).getByRole('button', { name: /طلب جديد/ }).click();
  await expect(page).toHaveURL(/\/orders\/new/, { timeout: 20_000 });
});

test('the digits 1 to 5 open a tool on this screen only, and not while typing', async ({ page }) => {
  await signIn(page, 'owner');
  await page.goto('/start');
  await onStart(page);
  // Typing a number in the search box is typing.
  const search = page.getByRole('searchbox', { name: 'بحث برقم الطلب أو جوال العميل' });
  await search.click();
  await page.keyboard.type('4');
  await expect(page).toHaveURL(/\/start$/);
  await expect(search).toHaveValue('4');
  await search.fill('');
  await page.locator('[data-testid="quick-start"] h2').click(); // out of the box
  // The fifth tool is «بيع سريع» since «طلبات اليوم» and «عميل جديد» moved before it (seen-home-order-login-polish-task.md, phase 1).
  await page.keyboard.press('5');
  await expect(page).toHaveURL(/\/sales/, { timeout: 20_000 });
  // Off the screen a digit is a digit.
  await page.goto('/orders');
  await expect(page.locator('#tour-orders-tabs')).toBeVisible({ timeout: 20_000 });
  await page.locator('#tour-orders-tabs').focus().catch(() => undefined);
  await page.keyboard.press('1');
  await page.waitForTimeout(500);
  await expect(page).toHaveURL(/\/orders$/);
});

test('the search, «طلبات اليوم», and «طلب جديد» that comes back here', async ({ page }) => {
  await signIn(page, 'owner');
  await page.goto('/start');
  await onStart(page);
  // A customer's mobile: the customers, on them.
  const search = page.getByRole('searchbox', { name: 'بحث برقم الطلب أو جوال العميل' });
  await search.fill(CUSTOMER.phone);
  await search.press('Enter');
  await expect(page).toHaveURL(new RegExp(`/customers\\?q=${CUSTOMER.phone}$`));
  await expect(page.getByText(CUSTOMER.name).filter({ visible: true }).first()).toBeVisible({ timeout: 20_000 });
  // An order number: the orders, searched.
  await page.goto('/start');
  await onStart(page);
  await page.getByRole('searchbox', { name: 'بحث برقم الطلب أو جوال العميل' }).fill('987654');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/orders\?q=987654$/);
  // «طلبات اليوم»: the open orders due by today, the filter seen and removable.
  await page.goto('/start');
  await onStart(page);
  await page.locator('[data-tool="today_orders"]').click();
  await expect(page).toHaveURL(/\/orders\?due=today$/);
  await expect(page.getByTestId('orders-due-today')).toBeVisible({ timeout: 20_000 });
  await page.getByRole('button', { name: 'إلغاء التصفية' }).click();
  await expect(page.getByTestId('orders-due-today')).toHaveCount(0);
  // «طلب جديد» from here: the customer first, and its way back is here.
  await page.goto('/start');
  await onStart(page);
  await page.locator('[data-tool="new_order"]').click();
  await expect(page).toHaveURL(/\/orders\/new\?from=start$/);
  await page.getByRole('button', { name: 'رجوع للوصول السريع' }).first().click();
  await onStart(page);
});

test('the screen fits the window at the eight sizes: nothing scrolls, every tile whole', async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page, 'owner');
  for (const [width, height] of FIT_SIZES) {
    await page.setViewportSize({ width, height });
    await page.goto('/start');
    await onStart(page);
    await page.waitForTimeout(400);
    const size = `${width}x${height}`;
    await expectNoPageScroll(page, `«الوصول السريع» at ${size}`);
    const tiles = await tools(page).evaluateAll((els) => els.map((e) => {
      const b = e.getBoundingClientRect();
      const cut = [...e.querySelectorAll('b, span')].some((c) => { const r = c.getBoundingClientRect(); return r.height > 0 && (r.bottom > b.bottom + 1 || r.top < b.top - 1); });
      return { key: e.getAttribute('data-tool'), top: b.top, bottom: b.bottom, left: b.left, right: b.right, cut };
    }));
    expect(tiles.map((t) => t.key), size).toEqual(TOOLS);
    // No cell of the grid is left empty (seen-home-order-login-polish-task.md, phase 1): every line of tiles
    // runs from one edge of the grid to the other, with nothing between two tiles but the grid's own gap.
    const left = Math.min(...tiles.map((t) => t.left)); const right = Math.max(...tiles.map((t) => t.right));
    for (const top of [...new Set(tiles.map((t) => Math.round(t.top)))]) {
      const line = tiles.filter((t) => t.top <= top + 1 && t.bottom > top + 1).sort((a, b) => a.left - b.left);
      const where = `«الوصول السريع» at ${size}, the line at ${top} (${line.map((t) => t.key).join(', ')})`;
      expect(line[0].left - left, `${where}: an empty cell at the left edge`).toBeLessThanOrEqual(2);
      expect(right - line[line.length - 1].right, `${where}: an empty cell at the right edge`).toBeLessThanOrEqual(2);
      for (let i = 1; i < line.length; i++) expect(line[i].left - line[i - 1].right, `${where}: an empty cell between ${line[i - 1].key} and ${line[i].key}`).toBeLessThanOrEqual(20);
    }
    // «طلب جديد» leads: the whole first line on a phone, a column as tall as all the lines on a computer.
    const lead = tiles[0]; const others = tiles.slice(1);
    if (others.every((t) => t.top >= lead.bottom - 1)) expect(lead.right - lead.left, `«طلب جديد» at ${size}: a line of its own`).toBeGreaterThanOrEqual(right - left - 2);
    else expect(lead.bottom - lead.top, `«طلب جديد» at ${size}: as tall as all the lines`).toBeGreaterThanOrEqual(Math.max(...others.map((t) => t.bottom)) - Math.min(...others.map((t) => t.top)) - 2);
    for (const t of tiles) {
      expect(t.top, `${t.key} at ${size}: under the top`).toBeGreaterThanOrEqual(0);
      expect(t.bottom, `${t.key} at ${size}: inside the window`).toBeLessThanOrEqual(height);
      expect(t.left, `${t.key} at ${size}`).toBeGreaterThanOrEqual(0);
      expect(t.right, `${t.key} at ${size}`).toBeLessThanOrEqual(width);
      expect(t.cut, `${t.key} at ${size}: its words are cut`).toBe(false);
    }
  }
});

test('who opens where: the cashier on the screen, the tailor on «شغلي», the accountant on «الرئيسية»', async ({ page }) => {
  await signIn(page, 'cashier');
  await page.goto('/');
  await onStart(page);
  await expect(page.locator('[data-tool="quick_sale"]')).toBeVisible();
  // A link to a named page still opens itself.
  await page.goto('/orders');
  await expect(page).toHaveURL(/\/orders$/);
});

test('the accountant has no such screen', async ({ page }) => {
  await signIn(page, 'accountant');
  await page.goto('/');
  await expect(page.getByTestId('accountant-home')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('quick-start-link-sidebar')).toHaveCount(0);
  await page.goto('/start');
  await expect(page.getByTestId('accountant-home')).toBeVisible({ timeout: 20_000 });
});

// Phase 2: «شغلي» is a tab inside «الطلبات», for whoever has work.
test('the tailor opens on «شغلي», a tab of «الطلبات»: the menu lights «الطلبات» and has no «شغلي»', async ({ page }) => {
  await signIn(page, 'tailor');
  await page.goto('/');
  await expect(page).toHaveURL(/\/my-work/, { timeout: 20_000 });
  await expect(page.getByTestId('my-work')).toBeVisible();
  await expect(page.getByTestId('my-by-stage')).toBeVisible({ timeout: 20_000 });
  const nav = page.getByRole('navigation').first();
  await expect(nav.getByRole('link', { name: 'شغلي' })).toHaveCount(0);
  await expect(nav.getByRole('link', { name: 'الطلبات' })).toHaveClass(/text-brand/);
  const tabs = page.locator('#tour-orders-tabs');
  await expect(tabs.getByRole('link', { name: 'شغلي' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('heading', { level: 2, name: 'الطلبات' }).first()).toBeVisible();
  // The first two tabs go back to the orders, each on its list.
  await tabs.getByRole('link', { name: 'المنتهية' }).click();
  await expect(page).toHaveURL(/\/orders\?tab=completed$/);
  await expect(page.locator('#tour-orders-tabs').getByRole('button', { name: 'المنتهية' })).toHaveAttribute('aria-pressed', 'true', { timeout: 20_000 });
  await page.locator('#tour-orders-tabs').getByRole('link', { name: 'شغلي' }).click();
  await expect(page).toHaveURL(/\/my-work$/);
});

test('an owner who does not sew sees «شغلي» nowhere; given an order, or «يقص», the tab is theirs', async ({ page }) => {
  await signIn(page, 'owner');
  await page.goto('/orders');
  const tabs = page.locator('#tour-orders-tabs');
  await expect(tabs.getByRole('button', { name: 'الجارية' })).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(1500);
  await expect(tabs.getByRole('link', { name: 'شغلي' })).toHaveCount(0);
  await expect(page.getByRole('navigation').first().getByRole('link', { name: 'شغلي' })).toHaveCount(0);
  // By its link: the orders instead.
  await page.goto('/my-work');
  await expect(page).toHaveURL(/\/orders$/, { timeout: 20_000 });

  // An open order given to them.
  const { error } = await db().from('orders').upsert({
    id: MINE, tenant_id: SHOP.tenantId, customer_id: CUSTOMER.id, customer_name: CUSTOMER.name, order_number: 2101,
    delivery_date: new Date(Date.now() + 2 * 86400000).toISOString(), total_amount: 100, paid_amount: 0,
    status: 'sewing', status_key: 'sewing', kind: 'tailoring', branch_id: SHOP.branchId, assigned_tailor_id: STAFF.owner.staffId,
  });
  if (error) throw new Error(`order seed: ${error.message}`);
  await page.reload();
  await expect(tabs.getByRole('link', { name: 'شغلي' })).toBeVisible({ timeout: 20_000 });
  // On a phone the tabs are the chips' row (seen-mobile-first-task.md): «شغلي» is in it, 44px high.
  await page.setViewportSize({ width: 390, height: 750 });
  const mine = page.locator('[data-chip-bar]').getByRole('link', { name: 'شغلي' });
  await expect(mine).toBeVisible({ timeout: 10_000 });
  expect((await mine.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await page.setViewportSize({ width: 1280, height: 720 });
  await tabs.getByRole('link', { name: 'شغلي' }).click();
  await expect(page).toHaveURL(/\/my-work$/);
  await expect(page.getByTestId('my-by-stage')).toContainText('خياطة', { timeout: 20_000 });
  await expect(page.getByTestId('my-cutting')).toHaveCount(0);

  // «يقص» alone is work too, and brings «للقص».
  await db().from('orders').delete().eq('id', MINE);
  await db().from('staff').update({ can_cut: true }).eq('id', STAFF.owner.staffId);
  await page.goto('/my-work');
  await expect(page.getByTestId('my-cutting')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('#tour-orders-tabs').getByRole('link', { name: 'شغلي' })).toHaveAttribute('aria-current', 'page');
});
