import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { db } from './db';
import { CUSTOMER, FABRIC, SHOP } from './fixtures';
import { chooseOrderCustomer, signIn } from './helpers';

// Golden path 13 (seen-measurement-templates-task.md, phase 7): the owner adds
// a measurement from the library and one of the shop's own, orders them and
// saves the template; enters their values in the «بيانات» view, finds them in
// «رسومي» and «بيانات ورسم»; saves the customer; makes an order and sees them
// in its details; and downloads the measurement sheet.
//
// The shop is put back as it was afterwards (template, options, the
// customer's measurements, the order), so the screens that follow
// (zz-screens) still match the shop that changed nothing.

test.use({ viewport: { width: 1440, height: 1000 } });

const OWN = 'طول التكة';
const LIBRARY = 'فتحة الإبط';
let original: { measurements: unknown; phone: unknown } | null = null;
let orderId: string | null = null;
let pathStartedAt = '';

/**
 * seen-order-sheet-untaxed-invoice-task.md, phase 5: while the sheet is drawn, each final page (A4, cut at
 * its edge) is looked at: its content no taller than the page, and no measurement, option or block crossing
 * its edge. The pages are off screen and gone once the file is made, so they are read as they are drawn.
 */
async function watchSheet(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __sheet: { pages: number[]; cut: string[] }; __sheetStop: () => void };
    const seen = new WeakSet<Element>();
    w.__sheet = { pages: [], cut: [] };
    const timer = setInterval(() => {
      for (const el of Array.from(document.querySelectorAll<HTMLElement>('[data-sheet-page]'))) {
        if (el.style.overflow !== 'hidden' || seen.has(el)) continue;
        seen.add(el);
        const box = el.getBoundingClientRect();
        w.__sheet.pages.push(el.scrollHeight);
        for (const part of Array.from(el.querySelectorAll('[data-field], [data-option], [data-block]'))) {
          const r = part.getBoundingClientRect();
          if (r.height > 0 && (r.top < box.top - 0.5 || r.bottom > box.bottom + 0.5)) w.__sheet.cut.push(`${el.dataset.sheetPage}: ${(part.textContent || '').trim().slice(0, 30)}`);
        }
      }
    }, 25);
    w.__sheetStop = () => clearInterval(timer);
  });
}

async function sheetReport(page: Page) {
  return page.evaluate(() => {
    const w = window as unknown as { __sheet: { pages: number[]; cut: string[] }; __sheetStop: () => void };
    w.__sheetStop();
    return w.__sheet;
  });
}

/** A PDF's sheets: jsPDF writes one «/Type /Page» object for each. */
const pdfSheets = (file: Buffer) => (file.toString('latin1').match(/\/Type \/Page(?![a-zA-Z])/g) || []).length;

test.beforeAll(async () => {
  pathStartedAt = new Date().toISOString();
  // Saving the customer in the form also rewrites the phone (+966...): both are put back.
  const { data } = await db().from('customers').select('measurements, phone').eq('id', CUSTOMER.id).single();
  original = { measurements: data?.measurements ?? null, phone: data?.phone ?? null };
});

test.afterAll(async () => {
  const sb = db();
  if (orderId) await sb.from('orders').delete().eq('id', orderId);
  // The order's «فاتورة جديدة» notification too (the dashboard's screen counts them).
  if (pathStartedAt) await sb.from('notifications').delete().eq('tenant_id', SHOP.tenantId).gte('created_at', pathStartedAt);
  if (original) await sb.from('customers').update(original).eq('id', CUSTOMER.id);
  await sb.from('tenant_measurement_fields').delete().eq('tenant_id', SHOP.tenantId);
  await sb.from('tenant_measurement_settings').delete().eq('tenant_id', SHOP.tenantId);
  await sb.from('tenant_style_options').delete().eq('tenant_id', SHOP.tenantId);
});

test('the shop\'s own measurements: the template, the three views, the order, the sheet', async ({ page }) => {
  test.setTimeout(240_000);
  const startedAt = new Date().toISOString();
  await signIn(page, 'owner');

  // 1. The template: one from the library, one of the shop's own, moved up, saved.
  await page.goto('/settings');
  // Its sections are in the sidebar now (seen-quickstart-settings-invoice-numbers-task.md, phase 2).
  await page.locator('[data-settings-sections]').getByRole('link', { name: 'قوالب المقاسات' }).click();
  await page.getByRole('button', { name: LIBRARY }).click();
  await page.getByRole('button', { name: 'مقاس جديد', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'مقاس جديد للمحل' });
  await dialog.getByLabel('الاسم بالعربي').fill(OWN);
  await dialog.getByRole('button', { name: 'أضف', exact: true }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole('button', { name: `انقل «${OWN}» لأعلى` }).click();
  await page.getByRole('button', { name: 'احفظ القالب' }).click();
  await expect(page.getByText('تم حفظ قالب المقاسات.')).toBeVisible();

  const { data: rows } = await db().from('tenant_measurement_fields').select('field_key, kind, label_ar, sort').eq('tenant_id', SHOP.tenantId);
  const own = rows?.find((r) => r.kind === 'custom');
  expect(own?.label_ar, 'the shop\'s own measurement is saved').toBe(OWN);
  expect(rows?.some((r) => r.field_key === 'armhole' && r.kind === 'library'), 'and the library one').toBe(true);
  const ownKey = own!.field_key as string;

  // 2. The customer: values in «بيانات», found again in «رسومي» and «بيانات ورسم».
  await page.goto('/customers');
  // The name is also in a copy hidden at this width: the visible one.
  await page.getByText(CUSTOMER.name).filter({ visible: true }).first().click();
  await page.getByRole('button', { name: 'تعديل البيانات' }).click();
  // A page, not a window (seen-customer-page-style-prefs-home-tab-task.md).
  await expect(page).toHaveURL(new RegExp(`/customers/${CUSTOMER.id}/edit$`));
  await expect(page.getByRole('heading', { level: 2, name: 'تعديل بيانات العميل' })).toBeVisible();
  const form = page.locator('form[data-customer-form]');
  // At 1440 the measurements share the width with the preferences: about
  // 609px, under the 640 the figure needs for its boxes (it shows its phone
  // layout there). The side panel folded, they have the page's width. (The page opens on «رسومي», its
  // preferences around the thobe and no side panel: «بيانات» first, seen-order-inline-customer-task.md.)
  await form.getByRole('tab', { name: 'بيانات', exact: true }).click();
  await form.getByRole('button', { name: 'طي لليسار' }).click();
  await expect(form.getByRole('button', { name: 'فتح التفضيلات والملاحظات' })).toBeVisible();
  await form.getByRole('textbox', { name: LIBRARY, exact: true }).fill('24');
  await form.getByRole('textbox', { name: OWN, exact: true }).fill('5');
  await form.getByRole('tab', { name: 'رسومي' }).click();
  // At this width the drawing has its cards around it (not the phone's bar).
  await expect(form.getByRole('textbox', { name: LIBRARY, exact: true })).toHaveValue('24');
  await expect(form.getByRole('textbox', { name: OWN, exact: true })).toHaveValue('5');
  await form.getByRole('tab', { name: 'بيانات ورسم' }).click();
  await expect(form.getByRole('textbox', { name: OWN, exact: true })).toHaveValue('5');
  await expect(form.getByRole('textbox', { name: LIBRARY, exact: true })).toHaveValue('24');
  await form.getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect(form).toBeHidden({ timeout: 20_000 });
  await expect(page).toHaveURL(/\/customers$/); // back to the list after the save

  const { data: saved } = await db().from('customers').select('measurements').eq('id', CUSTOMER.id).single();
  const custom = (saved?.measurements as { custom?: Record<string, number> } | null)?.custom ?? {};
  // Kept in centimetres whatever the shop types in (the test shop measures in inches).
  expect(custom.armhole, 'the library value is kept').toBeCloseTo(24 * 2.54, 2);
  expect(custom[ownKey], 'the shop\'s own value is kept').toBeCloseTo(5 * 2.54, 2);

  // 3. An order for the customer shows them in its details.
  await page.goto('/orders');
  await page.getByText('إنشاء طلب جديد').filter({ visible: true }).first().click();
  const orderForm = await chooseOrderCustomer(page, CUSTOMER.name);
  await orderForm.getByRole('button', { name: /اختر التاريخ/ }).click();
  await page.getByRole('button', { name: 'اليوم' }).click();
  await orderForm.getByRole('button', { name: 'اختر قماش...' }).click();
  await page.getByRole('option', { name: new RegExp(FABRIC.name) }).first().click();
  await orderForm.getByRole('textbox', { name: 'سعر القطعة' }).fill('200');
  await orderForm.getByRole('button', { name: 'حفظ الطلب' }).click();
  await expect(orderForm).toBeHidden({ timeout: 20_000 });
  // seen-remove-pos-mens-tailoring-task.md, phase 3: the summary with «طباعة الإيصال» now shows after any order;
  // «تم» goes back to the list. The one step this path gained.
  const savedPage = page.getByRole('region', { name: 'حُفظ الطلب' });
  await expect(savedPage.getByRole('button', { name: 'طباعة الإيصال' })).toBeVisible();
  await savedPage.getByRole('button', { name: 'تم', exact: true }).click();

  const { data: orders } = await db().from('orders').select('id, order_number').eq('tenant_id', SHOP.tenantId).gte('created_at', startedAt).order('created_at', { ascending: false }).limit(1);
  orderId = orders?.[0]?.id ?? null;
  expect(orderId, 'the order is made').toBeTruthy();
  await page.getByPlaceholder('ابحث برقم الطلب أو اسم العميل...').fill(String(orders![0].order_number));
  await page.getByRole('button', { name: 'التفاصيل' }).first().click();
  const details = page.getByRole('dialog', { name: 'تفاصيل الطلب' });
  await expect(details.getByText(OWN).filter({ visible: true }).first()).toBeVisible();
  await expect(details.getByText(LIBRARY).filter({ visible: true }).first()).toBeVisible();

  // 4. The measurement sheet, downloaded: مقاسات-<the customer>-<the order>.pdf (seen-order-sheet-untaxed-invoice-task.md, phase 2).
  const fileName = `مقاسات-${CUSTOMER.name}-${orders![0].order_number}.pdf`;
  await watchSheet(page);
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 60_000 }),
    details.getByRole('button', { name: 'ورقة المقاسات: تحميل PDF' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe(fileName);
  const file = readFileSync(await download.path());
  expect(file.subarray(0, 5).toString('latin1'), 'a PDF').toBe('%PDF-');
  expect(file.length, 'with its pages in it').toBeGreaterThan(30_000);
  // Phase 5: no page taller than A4, nothing cut at a page's edge, one sheet of paper for each page.
  const report = await sheetReport(page);
  expect(report.pages.length, 'the pages of the sheet were seen').toBeGreaterThan(0);
  expect(report.pages.filter((h) => h > 1123), 'no page taller than A4').toEqual([]);
  expect(report.cut, 'nothing crosses the edge of a page').toEqual([]);
  expect(pdfSheets(file), 'one sheet of paper for each page').toBe(report.pages.length);

  // 5. The same sheet from the order's row (phase 3, ق6): on a computer the ruler, «طباعة» and «PDF»; on a phone
  // the order's card, its sheet (seen-mobile-first-task.md: a card's actions are in its sheet).
  await page.keyboard.press('Escape');
  await expect(details).toBeHidden();
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: width > 1000 ? 1000 : 844 });
    let pdf: Locator;
    if (width > 1000) {
      await page.getByRole('button', { name: 'ورقة المقاسات', exact: true }).filter({ visible: true }).first().click();
      const menu = page.getByRole('menu', { name: 'ورقة المقاسات' });
      await expect(menu.getByRole('menuitem')).toHaveText(['طباعة', 'PDF']);
      pdf = menu.getByRole('menuitem', { name: 'PDF' });
    } else {
      await page.locator('[data-list-card]').filter({ hasText: CUSTOMER.name }).first().getByRole('button', { name: CUSTOMER.name }).click({ timeout: 20_000 });
      const sheet = page.getByRole('dialog');
      await expect(sheet.getByRole('button', { name: 'ورقة المقاسات: طباعة' })).toBeVisible();
      pdf = sheet.getByRole('button', { name: 'ورقة المقاسات: تحميل PDF' });
    }
    const [fromRow] = await Promise.all([page.waitForEvent('download', { timeout: 60_000 }), pdf.click()]);
    expect(fromRow.suggestedFilename(), `the same file from the row at ${width}`).toBe(fileName);
    await expect(pdf).toBeHidden();
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
});
