import { readFileSync, statSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { db } from './db';
import { PRODUCT, SHOP } from './fixtures';
import { signIn } from './helpers';

// seen-b2b-tax-invoice-official-task.md, phase 4 item 3: a tax invoice for a
// business at the POS. Without the buyer's national address the sale stops at
// «أكمل بيانات المنشأة»; once completed the invoice is issued with the buyer's
// CR and address kept, and its PDF is one A4 page under 1MB.
const BUYER = { company: 'مؤسسة الاختبار التجارية', vat: '302643542762553', cr: '1010101010' };
const ADDRESS = { street: 'شارع العليا', district: 'الورود', city: 'الرياض', building_number: '3311', postal_code: '12252' };

test('a business sale missing its address: the window asks, then the invoice is issued, its PDF one page under 1MB', async ({ page }) => {
  await signIn(page, 'owner');
  await page.goto('/sales');
  const openShift = page.getByRole('button', { name: 'تأكيد وفتح الوردية' });
  await page.getByRole('button', { name: 'نقطة البيع (POS)' }).first().click();
  await openShift.waitFor({ timeout: 8_000 }).catch(() => page.getByRole('button', { name: 'بيع جديد' }).click());
  if (await openShift.isVisible().catch(() => false)) await openShift.click();

  const search = page.getByPlaceholder('ابحث عن منتج أو باركود...');
  await expect(search).toBeVisible();
  await search.fill(PRODUCT.name);
  await page.getByText(PRODUCT.name).first().click();
  await page.keyboard.press('F8');

  // A business invoice: its window opens, with the name and VAT number only.
  await page.getByRole('button', { name: 'ضريبية (أعمال B2B)' }).click();
  const window = page.locator('[data-b2b-window]');
  await expect(window.getByText('أكمل بيانات المنشأة')).toBeVisible();
  await window.locator('#b2b-company').fill(BUYER.company);
  await window.locator('#b2b-trn').fill(BUYER.vat);
  await window.locator('[data-b2b-continue]').click();
  // No address: the window stays, the missing parts marked.
  await expect(window).toBeVisible();
  await expect(window.locator('#b2b-address-street')).toHaveAttribute('aria-invalid', 'true');

  await window.locator('#b2b-cr').fill(BUYER.cr);
  for (const [key, value] of Object.entries(ADDRESS)) await window.locator(`#b2b-address-${key}`).fill(value);
  await window.locator('[data-b2b-continue]').click();
  await expect(window).toBeHidden();

  await page.keyboard.press('Control+1');
  await page.keyboard.press('F9');

  // The window after the sale shows the A4 business invoice, not the till receipt (staging trial, INV-165).
  await expect(page.locator('[data-issued-preview="A4"]')).toBeVisible();
  await expect(page.locator('[data-issued-preview="A4"]')).toContainText(BUYER.company);

  // The database: the business invoice, to the company, with the buyer's CR and national address kept in it.
  const issued = () => db().from('tax_invoices').select('notes, customer_name').eq('tenant_id', SHOP.tenantId).eq('vat_number', BUYER.vat).maybeSingle();
  await expect.poll(async () => Boolean((await issued()).data), { message: 'the tax invoice for the business is issued', timeout: 20_000 }).toBe(true);
  const { data: invoice } = await issued();
  expect(invoice!.customer_name, 'the invoice is to the company, not «عميل نقدي»').toBe(BUYER.company);
  const meta = JSON.parse(String(invoice!.notes).slice('__INVOICE_EXT_METADATA__:'.length));
  expect(meta.b2b_cr).toBe(BUYER.cr);
  expect(meta.b2b_address).toMatchObject({ ...ADDRESS, country: 'SA' });

  // Its PDF: one A4 page, under 1MB.
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'تحميل PDF' }).first().click();
  const file = await (await download).path();
  expect(statSync(file).size, 'the PDF is under 1MB').toBeLessThan(1_000_000);
  const pages = readFileSync(file).toString('latin1').match(/\/Type\s*\/Page(?!s)/g) ?? [];
  expect(pages, 'one line: one page').toHaveLength(1);
});
