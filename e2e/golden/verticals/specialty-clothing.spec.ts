import { expect, test } from '@playwright/test';
import { db } from '../db';
import { chooseOrderCustomer, signInAs } from '../helpers';
import { verticalPath } from './flow';
import { VERTICAL_SHOPS } from './shops';

// seen-open-verticals-task.md, phase 0: the golden path of specialty_clothing.
const shop = VERTICAL_SHOPS.find((s) => s.vertical === 'specialty_clothing')!;
verticalPath(shop);

// Wave 3 (item 3): six sizes on a line make its pieces -- 10+20+15+8+4+3 = 60.
test('specialty_clothing: a six-size matrix sets the line to 60 pieces', async ({ page }) => {
  await signInAs(page, shop.ownerEmail);
  await page.goto('/orders', { waitUntil: 'domcontentloaded' });
  await page.getByText('إنشاء طلب جديد').first().click();
  const form = await chooseOrderCustomer(page, shop.customer.name); // the customer first (seen-order-flow-customer-first-task.md)
  await expect(form).toBeVisible({ timeout: 15_000 });
  // The sizes are behind «تفاصيل» (seen-quick-start-and-no-scroll-order-task.md, phase 3).
  await form.getByRole('button', { name: /^تفاصيل/ }).first().click();
  const details = page.getByRole('dialog', { name: /^تفاصيل / });
  const matrix = details.getByTestId('size-matrix');
  await expect(matrix).toBeVisible();
  for (const [size, qty] of [['S', '10'], ['M', '20'], ['L', '15'], ['XL', '8'], ['2XL', '4'], ['3XL', '3']] as const) {
    await matrix.getByLabel(size, { exact: true }).fill(qty);
  }
  await expect(matrix.getByTestId('size-matrix-total')).toContainText('60');
  // «تم», and the line itself is 60 pieces.
  await details.getByRole('button', { name: 'تم', exact: true }).click();
  await expect(form.getByRole('spinbutton', { name: 'الكمية (قطعة)' }).first()).toHaveValue('60');
});

// Wave 3 (item 5): the logo approved from its link -- before it, the order
// cannot go to cutting; after it, it can.
test('specialty_clothing: the design approved from its link lets the order go on', async ({ browser }) => {
  const orderId = 'ab300000-0000-4000-8000-000000000002';
  const token = 'ab300000-0000-4000-8000-0000000000dd';
  const photo = `${shop.tenantId}/${orderId}/logo.webp`;
  await db().from('orders').delete().eq('id', orderId);
  const ins = await db().from('orders').insert({
    id: orderId, tenant_id: shop.tenantId, customer_id: shop.customer.id, customer_name: shop.customer.name, order_number: 902,
    delivery_date: new Date(Date.now() + 9 * 86400000).toISOString(), total_amount: 100, paid_amount: 0,
    status: 'measurements_taken', status_key: 'design_approval', kind: 'tailoring', branch_id: shop.branchId,
    images: [photo], design_images: [photo], design_token: token, design_status: 'pending',
  });
  expect(ins.error).toBeNull();
  const tooEarly = await db().from('orders').update({ status: 'cutting', status_key: 'cutting' }).eq('id', orderId);
  expect(tooEarly.error?.message).toContain('اعتماد التصميم');

  const customer = await browser.newContext();
  const link = await customer.newPage();
  await link.goto(`/d/${token}`, { waitUntil: 'domcontentloaded' });
  await expect(link.getByTestId('public-design')).toBeVisible({ timeout: 20_000 });
  await link.getByLabel('اسمك').fill('مديرة المدرسة');
  await link.getByRole('button', { name: 'اعتمد التصميم' }).last().click();
  await expect(link.getByTestId('design-answered')).toBeVisible({ timeout: 15_000 });
  await customer.close();

  const { data } = await db().from('orders').select('design_status, design_responded_name').eq('id', orderId).single();
  expect(data).toEqual({ design_status: 'approved', design_responded_name: 'مديرة المدرسة' });
  const after = await db().from('orders').update({ status: 'cutting', status_key: 'cutting' }).eq('id', orderId);
  expect(after.error).toBeNull();
});

// Wave 3 (item 6): two partial deliveries of a 10-piece order (S 4, M 6):
// 5 first, then the rest -- nothing left.
test('specialty_clothing: two partial deliveries by size', async ({ page }) => {
  test.setTimeout(120_000);
  const orderId = 'ab300000-0000-4000-8000-000000000003';
  await db().from('orders').delete().eq('id', orderId);
  const ins = await db().from('orders').insert({
    id: orderId, tenant_id: shop.tenantId, customer_id: shop.customer.id, customer_name: shop.customer.name, order_number: 903,
    delivery_date: new Date(Date.now() + 9 * 86400000).toISOString(), total_amount: 500, paid_amount: 500,
    status: 'ready', status_key: 'ready', kind: 'tailoring', branch_id: shop.branchId, design_status: 'approved',
  });
  expect(ins.error).toBeNull();
  await db().from('order_items').insert({
    tenant_id: shop.tenantId, order_id: orderId, type: 'custom', name: 'قميص مدرسي', garment_type: 'قميص', quantity: 10, price: 50,
    attributes: { size_matrix: [{ size: 'S', qty: 4, meters: 1 }, { size: 'M', qty: 6, meters: 1 }] },
  });

  await signInAs(page, shop.ownerEmail);
  await page.goto('/orders', { waitUntil: 'domcontentloaded' });
  await page.getByPlaceholder('ابحث برقم الطلب أو اسم العميل...').fill('903');
  await page.getByRole('button', { name: 'التفاصيل' }).first().click();
  const section = page.getByTestId('partial-deliveries');
  await expect(section).toBeVisible({ timeout: 15_000 });
  await expect(section.getByTestId('deliveries-left')).toContainText('10');

  // First: S 2, M 3.
  await section.getByRole('button', { name: 'سند تسليم جديد' }).click();
  const dialog = page.getByRole('dialog', { name: 'سند تسليم جديد' });
  await dialog.getByLabel(/قميص مدرسي S/).fill('2');
  await dialog.getByLabel(/قميص مدرسي M/).fill('3');
  await dialog.getByRole('button', { name: /سجّل التسليم/ }).click();
  await expect(section.getByTestId('deliveries-left')).toContainText('5', { timeout: 15_000 });

  // Then the rest.
  await section.getByRole('button', { name: 'سند تسليم جديد' }).click();
  await dialog.getByRole('button', { name: 'كل المتبقي' }).click();
  await dialog.getByRole('button', { name: /سجّل التسليم/ }).click();
  await expect(section.getByTestId('deliveries-left')).toContainText('تم تسليم كل القطع', { timeout: 15_000 });
  const { count } = await db().from('order_deliveries').select('id', { count: 'exact', head: true }).eq('order_id', orderId);
  expect(count).toBe(2);
});
