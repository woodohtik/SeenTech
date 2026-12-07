import { expect, test } from '@playwright/test';
import { db } from '../db';
import { chooseOrderCustomer, signInAs } from '../helpers';
import { verticalPath } from './flow';
import { VERTICAL_SHOPS } from './shops';

// seen-open-verticals-task.md, phase 0: the golden path of furniture.
const shop = VERTICAL_SHOPS.find((s) => s.vertical === 'furniture')!;
verticalPath(shop);

// Wave 2 (item 3): a curtain line's calculator matches the sum worked by hand:
// 200 x 250 cm, pleats x2.5, 140 cm cloth, hems 15 / 20 / 5 ->
// 285 cm drop, 510 cm wide = 4 widths, 11.4 m.
test('furniture: the curtain calculator matches the hand sum', async ({ page }) => {
  await signInAs(page, shop.ownerEmail);
  await page.goto('/orders', { waitUntil: 'domcontentloaded' });
  await page.getByText('إنشاء طلب جديد').first().click();
  const form = await chooseOrderCustomer(page, shop.customer.name); // the customer first (seen-order-flow-customer-first-task.md)
  await expect(form).toBeVisible({ timeout: 15_000 });
  // The piece's own fields are behind «تفاصيل» (seen-quick-start-and-no-scroll-order-task.md, phase 3).
  await form.getByRole('button', { name: /^تفاصيل/ }).first().click();
  const details = page.getByRole('dialog', { name: /^تفاصيل / });
  await details.getByText('نوع القطعة', { exact: true }).locator('..').getByRole('button').first().click();
  await page.getByRole('option', { name: 'ستارة', exact: true }).click();
  const calc = details.getByTestId('curtain-calculator');
  await expect(calc).toBeVisible();
  await calc.getByLabel('عرض الفتحة (سم)').fill('200');
  await calc.getByLabel('الارتفاع (سم)').fill('250');
  await calc.getByLabel('عرض القماش (سم)').fill('140');
  const result = calc.getByTestId('curtain-result-0');
  await expect(result).toContainText('4 عرض');
  await expect(result).toContainText('285');
  await expect(result).toContainText('11.4');
});

// Wave 2 (shared item 3, item 4): a quote with two options, approved from
// the customer's link, then turned into an order by the shop.
test('furniture: a two-option quote approved from its link becomes an order', async ({ page, browser }) => {
  test.setTimeout(120_000);
  const quoteId = 'aa200000-0000-4000-8000-000000000001';
  const token = 'aa200000-0000-4000-8000-0000000000aa';
  await db().from('quotes').delete().eq('id', quoteId);
  const ins = await db().from('quotes').insert({
    id: quoteId, tenant_id: shop.tenantId, customer_id: shop.customer.id, customer_name: shop.customer.name,
    status: 'sent', valid_until: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10), deposit_percent: 0, token,
  });
  expect(ins.error).toBeNull();
  await db().from('quote_lines').insert([
    { quote_id: quoteId, tenant_id: shop.tenantId, option_key: 'أ', kind: 'piece', garment_type: 'كنب', name: 'كنب مخمل', quantity: 1, price: 2000, sort: 1 },
    { quote_id: quoteId, tenant_id: shop.tenantId, option_key: 'ب', kind: 'piece', garment_type: 'كنب', name: 'كنب جلد', quantity: 1, price: 3000, sort: 2 },
  ]);

  // The customer, with no account: the link, option B, their name.
  const customer = await browser.newContext();
  const link = await customer.newPage();
  await link.goto(`/q/${token}`, { waitUntil: 'domcontentloaded' });
  const view = link.getByTestId('public-quote');
  await expect(view).toBeVisible({ timeout: 20_000 });
  await expect(link.getByTestId('quote-option-أ')).toBeVisible();
  await link.getByTestId('quote-option-ب').getByRole('radio').check();
  await link.getByLabel('اسمك').fill('عميل الاختبار');
  await link.getByRole('button', { name: 'اعتمد الخيار ب' }).click();
  await expect(link.getByTestId('quote-answered')).toBeVisible({ timeout: 15_000 });
  await customer.close();
  const { data: approved } = await db().from('quotes').select('status, chosen_option, responded_name').eq('id', quoteId).single();
  expect(approved).toEqual({ status: 'approved', chosen_option: 'ب', responded_name: 'عميل الاختبار' });

  // The shop turns it into an order.
  await signInAs(page, shop.ownerEmail);
  await page.goto('/quotes', { waitUntil: 'domcontentloaded' });
  await page.getByTestId('quotes-page').getByRole('button', { name: new RegExp(shop.customer.name) }).first().click();
  const convert = page.getByTestId('quote-convert');
  await expect(convert).toBeVisible({ timeout: 15_000 });
  await convert.getByRole('button', { name: 'حوّل لطلب' }).click();
  await expect.poll(async () => (await db().from('quotes').select('status, order_id').eq('id', quoteId).single()).data?.status, { timeout: 20_000 }).toBe('converted');
  const { data: q } = await db().from('quotes').select('order_id').eq('id', quoteId).single();
  const { data: order } = await db().from('orders').select('total_amount').eq('id', q!.order_id).single();
  expect(Number(order!.total_amount)).toBeGreaterThanOrEqual(3000);
});
