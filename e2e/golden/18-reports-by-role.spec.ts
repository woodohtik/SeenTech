import { expect, test } from '@playwright/test';
import { signIn } from './helpers';

// seen-reports-by-role-study.md, phase 1: what each member of staff reads.

test('the warehouse keeper: the stock and suppliers reports, nothing else', async ({ page }) => {
  await signIn(page, 'warehouse');
  const nav = page.getByRole('navigation').first();
  await expect(nav.getByRole('link', { name: 'التقارير' })).toBeVisible();
  await nav.getByRole('link', { name: 'التقارير' }).click();
  await expect(page).toHaveURL(/\/reports/);
  await expect(page.locator('#tab-btn-inventory')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('#tab-btn-suppliers_purchases')).toBeVisible();
  for (const hidden of ['general', 'financial', 'orders', 'staff', 'vat', 'zreports', 'tailor_commissions']) {
    await expect(page.locator(`#tab-btn-${hidden}`), hidden).toHaveCount(0);
  }
  // Opened on its own tab, and the orders and customers never asked for.
  await expect(page.locator('#tab-btn-inventory')).toHaveClass(/bg-brand/);
});

test("the owner: every reports tab, the period's readings, and the tax tab says when the next return is due", async ({ page }) => {
  await signIn(page, 'owner');
  await page.goto('/reports');
  await expect(page.locator('#tab-btn-general')).toBeVisible({ timeout: 20_000 });
  // Phase 5d: the headline numbers are the database's (report_money_readings).
  await expect(page.getByRole('heading', { name: 'قراءات الفترة' })).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('#period-net-sales')).toBeVisible();
  await expect(page.locator('#period-on-time')).toBeVisible();
  // Phase 6a: the cash differences and discounts by employee (report_attention).
  await expect(page.getByRole('heading', { name: 'حسب الموظف', exact: true })).toBeVisible({ timeout: 20_000 });
  await page.locator('#tab-btn-vat').click();
  await expect(page.getByTestId('vat-return-due')).toContainText('الإقرار القادم');
});

// seen-reports-by-role-study.md, phase 3: «الرئيسية» by job.
// «يحتاج انتباهك اليوم» and the week's summary left «الرئيسية» (seen-home-order-login-polish-task.md, phase 1,
// decision 4): their files and readings stay for the reports, the home page no longer shows them.
test("the owner's home has neither «يحتاج انتباهك اليوم» nor the week's summary", async ({ page }) => {
  await signIn(page, 'owner');
  await page.goto('/dashboard');
  const gift = page.getByRole('link', { name: 'برنامج الإحالة' });
  await expect(gift).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(1500);
  await expect(page.getByTestId('home-attention')).toHaveCount(0);
  await expect(page.getByTestId('home-weekly')).toHaveCount(0);
  await expect(page.getByText('يحتاج انتباهك اليوم')).toHaveCount(0);
  // The referral program is the gift button beside the bell now, not a section of the menu.
  await expect(page.getByRole('navigation').first().getByRole('link', { name: 'برنامج الإحالة' })).toHaveCount(0);
  await gift.click();
  await expect(page).toHaveURL(/\/referral$/);
});

test("the manager opens today's operations", async ({ page }) => {
  await signIn(page, 'manager');
  await page.goto('/dashboard');
  await expect(page.getByTestId('manager-home')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('تشغيل اليوم').first()).toBeVisible();
  await expect(page.getByTestId('home-workshop-load')).toBeVisible();
  await expect(page.getByTestId('home-today-sales')).toBeVisible();
});

test('the cashier has no «الرئيسية»: the menu has none, the link refuses', async ({ page }) => {
  await signIn(page, 'cashier');
  const nav = page.getByRole('navigation').first();
  await expect(nav.getByRole('link', { name: 'المبيعات' })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'الرئيسية' })).toHaveCount(0);
  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { name: 'عفواً، لا تملك الصلاحية للوصول' })).toBeVisible();
});

test('the accountant opens the money: sales and collection, the tax, the debts', async ({ page }) => {
  await signIn(page, 'accountant');
  await page.goto('/dashboard');
  await expect(page.getByTestId('accountant-home')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('home-money-by-method')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('home-vat-due')).toBeVisible();
  await expect(page.getByTestId('home-debt-aging')).toBeVisible();
  await expect(page.getByTestId('home-workshop-load')).toHaveCount(0);
});

test('the warehouse keeper opens the stock: low items, the cloth short, no sales', async ({ page }) => {
  await signIn(page, 'warehouse');
  await page.goto('/dashboard');
  await expect(page.getByTestId('warehouse-home')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('home-low-stock')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('home-fabric-need')).toBeVisible();
  await expect(page.getByTestId('home-today-sales')).toHaveCount(0);
});

test('the cashier\'s orders page opens on «مكتب الطلبات»; the owner\'s does not', async ({ page }) => {
  await signIn(page, 'cashier');
  await page.goto('/orders');
  await expect(page.getByTestId('orders-desk')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('desk-ready-today')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('desk-collect')).toBeVisible();
});

test('the owner\'s orders page has no desk', async ({ page }) => {
  await signIn(page, 'owner');
  await page.goto('/orders');
  await expect(page.getByRole('heading', { level: 2, name: 'الطلبات' }).first()).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('orders-desk')).toHaveCount(0);
});

// seen-reports-by-role-study.md, phase 4: the tailor starts on «شغلي».
test('the tailor lands on «شغلي»: by stage, what is due, their own commission', async ({ page }) => {
  await signIn(page, 'tailor');
  await page.goto('/');
  await expect(page).toHaveURL(/\/my-work/, { timeout: 20_000 });
  await expect(page.getByTestId('my-work')).toBeVisible();
  await expect(page.getByTestId('my-by-stage')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('my-due-soon')).toBeVisible();
  await expect(page.locator('#my-commission')).toBeVisible();
  // seen-quick-start-and-no-scroll-order-task.md, phase 2: «شغلي» is a tab inside «الطلبات», not a section.
  const nav = page.getByRole('navigation').first();
  await expect(nav.getByRole('link', { name: 'شغلي' })).toHaveCount(0);
  await expect(page.locator('#tour-orders-tabs').getByRole('link', { name: 'شغلي' })).toHaveAttribute('aria-current', 'page');
});
