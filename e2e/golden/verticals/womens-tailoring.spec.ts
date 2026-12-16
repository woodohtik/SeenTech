import { expect, test } from '@playwright/test';
import { db } from '../db';
import { chooseOrderCustomer, signInAs } from '../helpers';
import { verticalPath } from './flow';
import { VERTICAL_SHOPS } from './shops';

// seen-open-verticals-task.md, phase 0: the golden path of womens_tailoring.
const shop = VERTICAL_SHOPS.find((s) => s.vertical === 'womens_tailoring')!;
verticalPath(shop);

// Wave 1 (question 2's default): a customer's measurements are the women's list, not the thobe's.
test("womens_tailoring: the customer form takes the women's measurements", async ({ page }) => {
  await signInAs(page, shop.ownerEmail);
  await page.goto('/customers', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'إضافة عميل جديد' }).first().click();
  await expect(page.getByLabel('الصدر (دوران)', { exact: true })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByLabel('الأرداف (الورك)', { exact: true })).toBeVisible();
  // The others are off until the shop turns them on: no «مقاسات متقدمة» button
  // (seen-measurements-default-view-fields-style-on-order-task.md).
  await expect(page.getByLabel('تحت الصدر', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /مقاسات متقدمة/ })).toHaveCount(0);
  // Not the thobe's.
  await expect(page.getByLabel('طول الكبك', { exact: true })).toHaveCount(0);
});

// Wave 1 (shared item 2): a fitting booked from the order's details.
test('womens_tailoring: a fitting booked on the order', async ({ page }) => {
  await signInAs(page, shop.ownerEmail);
  await page.goto('/orders', { waitUntil: 'domcontentloaded' });
  // The flow above delivered this order: it is in the completed tab.
  await page.getByRole('button', { name: 'المنتهية', exact: true }).first().click();
  await page.getByRole('button', { name: 'التفاصيل' }).first().click();
  const section = page.getByTestId('order-appointments');
  await expect(section).toBeVisible({ timeout: 15_000 });
  await section.getByRole('button', { name: 'موعد جديد' }).click();
  const when = new Date(Date.now() + 3 * 86400000);
  const local = `${when.getFullYear()}-${String(when.getMonth() + 1).padStart(2, '0')}-${String(when.getDate()).padStart(2, '0')}T16:30`;
  await section.getByLabel('الوقت').fill(local);
  await section.getByLabel('ملاحظة').fill('البروفة الأولى');
  await section.getByRole('button', { name: 'احجز الموعد' }).click();
  await expect(section.getByText('البروفة الأولى')).toBeVisible({ timeout: 15_000 });
  const { data } = await db().from('appointments').select('kind, notes').eq('order_id', shop.order!.id);
  expect(data).toEqual([{ kind: 'fitting', notes: 'البروفة الأولى' }]);
});

// Wave 1 (shared item 5): the shop's urgent fee -- a service marked for it --
// joins the order when it is marked «مستعجل», and leaves when unmarked.
test('womens_tailoring: the urgent fee follows «مستعجل»', async ({ page }) => {
  const feeId = 'f2000000-0000-4000-8000-0000000000e1';
  await db().from('inventory_items').upsert({
    id: feeId, tenant_id: shop.tenantId, name: 'رسوم استعجال', category: 'other', category_key: 'other',
    unit: 'piece', base_unit: 'piece', conversion_rate: 1, sku: 'GOLD-URG', price_per_unit: 50, is_service: true, adds_to_urgent: true,
  });
  await signInAs(page, shop.ownerEmail);
  await page.goto('/orders', { waitUntil: 'domcontentloaded' });
  await page.getByText('إنشاء طلب جديد').first().click();
  const form = await chooseOrderCustomer(page, shop.customer.name); // the customer first (seen-order-flow-customer-first-task.md)
  await expect(form).toBeVisible({ timeout: 15_000 });
  // The order's lines are buttons (seen-order-measure-inline-task.md): the piece, and the fee once it is there.
  const lines = form.locator('[data-order-piece]').filter({ visible: true });
  const fee = lines.filter({ hasText: 'رسوم استعجال' });
  await expect(lines).toHaveCount(1);
  // The occasion and «مستعجل» are behind «المناسبة» where the top strip has no room for them
  // (seen-quick-start-and-no-scroll-order-task.md, phase 3).
  await form.getByRole('button', { name: 'المناسبة' }).click();
  const occasion = page.getByRole('dialog', { name: 'المناسبة' });
  await occasion.getByRole('checkbox', { name: 'مستعجل' }).click();
  await expect(lines).toHaveCount(2);
  await expect(fee).toContainText('1 × 50');
  await expect(lines.first(), 'the piece is still the one shown').toHaveAttribute('aria-pressed', 'true');
  await occasion.getByRole('checkbox', { name: 'مستعجل' }).click();
  await expect(fee).toHaveCount(0);
});
