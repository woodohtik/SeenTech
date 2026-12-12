import { expect, test } from '@playwright/test';
import { db } from './db';
import { PRODUCT, SHOP } from './fixtures';
import { signIn } from './helpers';

// seen-quickstart-settings-invoice-numbers-task.md, phase 4.
//  - «الإعدادات» opens its sections in the sidebar, in three groups; a section is a link, the open one marked;
//    no second row of tabs on a computer; a folded sidebar opens there and folds back after.
//  - «ترقيم الفواتير»: a number below the last invoice is refused before saving; a higher one is saved and
//    the next sale takes it.

test('«الإعدادات» shows its sections in the sidebar, and a folded sidebar opens only there', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await signIn(page, 'owner');
  await page.goto('/dashboard');
  const aside = page.locator('aside').first();
  await aside.getByRole('button', { name: 'طي القائمة الجانبية' }).click();
  await expect(aside.locator('[data-nav-label]')).toHaveCount(0);

  await aside.getByRole('link', { name: 'الإعدادات' }).click();
  const sections = aside.locator('[data-settings-sections]');
  await expect(sections).toBeVisible();
  await expect(sections.getByRole('heading')).toHaveText(['النشاط', 'النظام', 'الإدارة']);
  await expect(sections.getByRole('link', { name: 'الملف الشخصي' })).toHaveAttribute('aria-current', 'page');

  await sections.getByRole('link', { name: 'تخطيط الفاتورة' }).click();
  await expect(page).toHaveURL(/\/settings\?tab=invoice$/);
  await expect(sections.getByRole('link', { name: 'تخطيط الفاتورة' })).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('[data-invoice-numbering]')).toBeVisible();
  // No second navigation on a computer: the row of tabs is gone from the page.
  await expect(page.locator('main').getByRole('button', { name: 'تخطيط الفاتورة' })).toHaveCount(0);

  await aside.getByRole('link', { name: 'الطلبات' }).click();
  await expect(page).toHaveURL(/\/orders/);
  await expect(sections).toHaveCount(0);
  await expect(aside.locator('[data-nav-label]'), 'the folded sidebar folds back').toHaveCount(0);
});

test('«ترقيم الفواتير»: a low number is refused, a higher one is taken by the next sale', async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1366, height: 768 });
  await signIn(page, 'owner');
  await page.goto('/settings?tab=invoice');
  const card = page.locator('[data-invoice-numbering]');
  const field = card.getByLabel('ابدأ الترقيم من');

  await field.fill('5');
  await expect(card.getByRole('alert')).toContainText('لازم يكون أكبر من آخر فاتورة صدرت');
  await expect(card.getByRole('button', { name: 'حفظ' })).toBeDisabled();

  // 1000 as the task says, or past this shop's own numbers when a run before took it.
  const min = Number((await card.locator('dt', { hasText: 'أقل رقم مسموح' }).locator('xpath=following-sibling::dd').innerText()).trim());
  const start = Math.max(1000, min + 10);
  await field.fill(String(start));
  await expect(card).toContainText(`INV-${start}`);
  await card.getByRole('button', { name: 'حفظ' }).click();
  // useConfirm's window is an alertdialog (as in 26-mens-shop-without-pos).
  await page.getByRole('alertdialog').getByRole('button', { name: 'حفظ' }).click();
  await expect(card).toContainText('انحفظ');
  await expect(card.locator('dd', { hasText: `INV-${start}` })).toBeVisible();

  // The next sale is INV-<start>.
  await page.goto('/sales');
  const openShift = page.getByRole('button', { name: 'تأكيد وفتح الوردية' });
  await page.getByRole('button', { name: 'نقطة البيع (POS)' }).first().click();
  await openShift.waitFor({ timeout: 8_000 }).catch(() => page.getByRole('button', { name: 'بيع جديد' }).click());
  if (await openShift.isVisible().catch(() => false)) await openShift.click();
  const search = page.getByPlaceholder('ابحث عن منتج أو باركود...');
  await search.fill(PRODUCT.name);
  await page.getByText(PRODUCT.name).first().click();
  await page.keyboard.press('F8');
  await page.keyboard.press('Control+1');
  await page.keyboard.press('F9');
  // Founder's ruling (12 Dec): the cashier screen reserves numbers for offline sales as it opens
  // (topUpOfflineNumbers), from the same counter, so the sale is INV-<start> or the number right
  // after the block this device took from <start> -- never a number skipped for nothing.
  const firstSale = async () => {
    const { data: blocks } = await db().from('offline_number_blocks').select('invoice_from, size')
      .eq('tenant_id', SHOP.tenantId).gte('invoice_from', start).order('invoice_from');
    let n = start;
    for (const b of blocks ?? []) if (Number(b.invoice_from) === n) n += Number(b.size);
    const { data } = await db().from('tax_invoices').select('id').eq('tenant_id', SHOP.tenantId).eq('invoice_number', `INV-${n}`).maybeSingle();
    return data ? n : null;
  };
  await expect.poll(firstSale, { message: `the sale is INV-${start}, or right after the device's offline numbers`, timeout: 20_000 }).not.toBeNull();
  await expect(page.locator('[role="dialog"]').getByText(`INV-${await firstSale()}`).first()).toBeVisible();
});
