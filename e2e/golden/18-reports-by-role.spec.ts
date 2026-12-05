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

test('the owner: every reports tab, and the tax tab says when the next return is due', async ({ page }) => {
  await signIn(page, 'owner');
  await page.goto('/reports');
  await expect(page.locator('#tab-btn-general')).toBeVisible({ timeout: 20_000 });
  await page.locator('#tab-btn-vat').click();
  await expect(page.getByTestId('vat-return-due')).toContainText('الإقرار القادم');
});
