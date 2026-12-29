import { expect, test, type Locator, type Page, type Route } from '@playwright/test';
import { db } from './db';
import { TEST_PASSWORD } from './fixtures';
import { trialEmail } from './trialShop';
import { findWord } from './verticals/flow';

// Golden path 45 (seen-clothing-direction-task.md, phase 1): women's tailoring is open. A new women's workshop signs
// up from the sign-up screen (its «خياطة نسائية» pill) -> «الوصول السريع» -> «دليل أول طلب» -> an order of an abaya
// and an evening dress with the customer's measurements -> a deposit -> its invoice -> «مبروك» -> Salem, the work
// card and the tracking page -> handed over, the rest paid. On every screen on the way: no men's word (ثوب، ياقة،
// كبك) where it should say the piece. Shots in golden-screens/womens-signup (artifact golden-screens).

test.use({ actionTimeout: 20_000 });

const SHOTS = 'golden-screens/womens-signup';
const MENS_WORDS = ['ثوب', 'ياقة', 'كبك'];
const guide = (page: Page) => page.locator('[data-first-order-guide]');
const party = (page: Page) => page.locator('[data-celebration]');
const unique = () => `${Date.now()}${Math.floor(Math.random() * 1000)}`;

/** The men's words in a piece of the screen, each with the words around it. */
async function mensWords(where: string, scope: Locator): Promise<string[]> {
  const text = await scope.innerText();
  return MENS_WORDS.flatMap((word) => {
    const at = findWord(text, word);
    return at < 0 ? [] : [`${where}: «${word}» in «${text.slice(Math.max(0, at - 25), at + word.length + 25).replace(/\s+/g, ' ')}»`];
  });
}

async function atStep(page: Page, key: string) {
  await expect(guide(page)).toHaveAttribute('data-first-order-guide', key, { timeout: 20_000 });
}

/** An optional step of the guide still showing after it was done: «التالي». */
async function past(page: Page, key: string) {
  await page.waitForTimeout(800);
  if ((await guide(page).getAttribute('data-first-order-guide').catch(() => null)) === key) {
    await guide(page).getByRole('button', { name: 'التالي' }).click();
  }
}

/** The chosen piece's card: a women's workshop takes body measurements, so its order is the one-page form, one card at a time. */
const card = (form: Locator, index: number) => form.locator(`[data-order-piece-card="${index}"]`).filter({ visible: true });

/** A piece's type (نوع القطعة), from its «تفاصيل» window. */
async function pieceType(page: Page, form: Locator, index: number, type: string) {
  await card(form, index).getByRole('button', { name: /تفاصيل/ }).click();
  const window = page.getByRole('dialog').last();
  const field = window.getByRole('group', { name: 'نوع القطعة' });
  await field.getByRole('button').first().click();
  await page.getByRole('option', { name: type, exact: true }).click();
  // The abaya's own fields come with it.
  if (type === 'عباية') await expect(window.getByRole('group', { name: 'نوع العباية' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(window).toBeHidden({ timeout: 10_000 });
}

/** Salem in CI: no provider here, so its status is drawn (as 41-salem-chat does). */
async function drawSalem(page: Page) {
  const status = { isEnabled: true, remaining: 30, dailyLimit: 30, optedIn: true, canOptIn: true, provider: 'openai' };
  await page.route('**/api/assistant-settings/status', (route: Route) => route.fulfill({ json: status }));
  await page.route('**/api/assistant/conversations**', (route: Route) => route.fulfill({ json: { conversations: [] } }));
}

test('a women\'s workshop signs up from the sign-up screen and hands over its first order', async ({ browser }) => {
  test.setTimeout(420_000);
  const page = await (await browser.newContext({ viewport: { width: 1366, height: 768 } })).newPage();
  const email = trialEmail('womens-signup');
  const found: string[] = [];
  await drawSalem(page);

  // 1. The sign-up screen: «خياطة نسائية» is open, chosen by its pill.
  await page.addInitScript(() => { try { localStorage.setItem('hasSeenOnboarding', 'true'); } catch { /* none */ } });
  await page.goto('/login?view=register');
  const pill = page.getByRole('radio', { name: /خياطة نسائية/ });
  await expect(pill).toBeEnabled({ timeout: 20_000 });
  await expect(pill).not.toContainText('قريباً');
  await pill.click();
  await expect(pill).toHaveAttribute('aria-checked', 'true');
  await page.getByLabel(/^الاسم الكامل/).fill('نورة صاحبة المشغل');
  await page.getByLabel(/^رقم الجوال/).fill(`05${unique().slice(-8)}`);
  await page.getByLabel(/^البريد الإلكتروني/).fill(email);
  await page.getByLabel(/^كلمة المرور/).first().fill(TEST_PASSWORD);
  await page.getByRole('checkbox').check();
  await page.screenshot({ path: `${SHOTS}/1-sign-up.png` });
  await page.getByRole('button', { name: 'إنشاء حساب' }).click();

  // 2. «الوصول السريع», the shop a women's workshop.
  await expect(page).toHaveURL(/\/start$/, { timeout: 40_000 });
  const { data: shop } = await db().from('tenants').select('id, name, vertical, measurement_unit').eq('owner_email', email).single();
  expect(shop?.vertical, 'the shop is a women\'s workshop').toBe('womens_tailoring');
  expect(shop?.measurement_unit, 'a new women\'s workshop measures in centimetres').toBe('cm');
  await atStep(page, 'new_order');
  found.push(...await mensWords('الوصول السريع', page.locator('body')));
  await page.screenshot({ path: `${SHOTS}/2-start.png` });
  await page.locator('[data-tool="new_order"]').first().click();
  await expect(page).toHaveURL(/\/orders\/new/);

  // 3. The guide: a new customer, «مبروك! أضفت أول عميل».
  await atStep(page, 'customer');
  const form = page.getByRole('region', { name: 'إنشاء طلب جديد' });
  await form.getByRole('combobox', { name: 'العميل' }).fill('0551237744');
  await page.getByRole('option', { name: /كعميل جديد|^عميل جديد$/ }).first().click();
  const box = page.getByRole('group', { name: 'عميل جديد' });
  await box.getByRole('textbox', { name: 'الاسم' }).fill('أم سارة');
  await box.getByRole('button', { name: 'إضافة' }).click();
  await expect(party(page)).toHaveAttribute('data-celebration', 'first_customer', { timeout: 20_000 });
  found.push(...await mensWords('مبروك أول عميل', party(page)));
  await party(page).getByRole('button', { name: 'لاحقاً' }).click();

  // 4. The first piece: the customer's fabric («قماش العميل»: «قماش خارجي» is the thobe shops' word), an abaya.
  await atStep(page, 'piece');
  found.push(...await mensWords('دليل أول طلب', guide(page)));
  await form.getByRole('button', { name: 'اختر قماش...' }).first().click();
  await page.getByRole('option', { name: /قماش العميل/ }).first().click();
  await pieceType(page, form, 0, 'عباية');
  await page.screenshot({ path: `${SHOTS}/3-abaya.png` });

  // 5. The measurements: the women's, not the thobe's.
  await atStep(page, 'measure');
  // A new women's workshop measures in centimetres (the founder, 2026-12-27): 92 and 100 go in as they are.
  await expect(page.getByText('الوحدة: سم').filter({ visible: true }).first()).toBeVisible({ timeout: 10_000 });
  const chest = page.getByLabel('الصدر (دوران)', { exact: true }).filter({ visible: true }).first();
  const hips = page.getByLabel('الأرداف (الورك)', { exact: true }).filter({ visible: true }).first();
  await chest.fill('92');
  await hips.fill('100');
  await expect(chest).not.toHaveAttribute('aria-invalid', 'true');
  await expect(hips).not.toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByLabel('طول الكبك', { exact: true }).filter({ visible: true })).toHaveCount(0);
  found.push(...await mensWords('المقاسات', form));
  await page.screenshot({ path: `${SHOTS}/4-measurements.png` });
  await past(page, 'measure');

  // 6. The price and the date.
  await atStep(page, 'price');
  await form.getByRole('textbox', { name: 'سعر القطعة' }).first().fill('350');
  await atStep(page, 'when');
  await form.getByRole('button', { name: /اختر التاريخ/ }).click();
  await page.getByRole('button', { name: 'اليوم' }).click();

  // 7. A second piece: an evening dress.
  await atStep(page, 'money');
  await form.getByRole('button', { name: 'تفصيل جديد' }).first().click();
  await expect(card(form, 1)).toHaveCount(1, { timeout: 10_000 });
  await card(form, 1).getByRole('button', { name: 'اختر قماش...' }).click();
  await page.getByRole('option', { name: /قماش العميل/ }).first().click();
  await pieceType(page, form, 1, 'فستان سهرة');
  await card(form, 1).getByRole('textbox', { name: 'سعر القطعة' }).fill('450');

  // 8. A deposit, then «حفظ الطلب» (the shift opened from the order when the money asks for it).
  await form.getByRole('textbox', { name: 'المدفوع الآن' }).fill('300');
  await past(page, 'money');
  await page.screenshot({ path: `${SHOTS}/5-deposit.png` });
  await page.locator('[data-order-save]').first().click();
  const openShift = page.getByRole('button', { name: 'تأكيد وفتح الوردية' });
  if (await openShift.waitFor({ timeout: 8_000 }).then(() => true, () => false)) await openShift.click();

  // 9. Saved: «مبروك! أول طلب في سين», and its invoice.
  await expect(party(page)).toHaveAttribute('data-celebration', 'first_order', { timeout: 30_000 });
  found.push(...await mensWords('مبروك أول طلب', party(page)));
  await page.screenshot({ path: `${SHOTS}/6-first-order.png` });
  const { data: order } = await db().from('orders').select('id, order_number, total_amount, paid_amount, remaining_amount, tracking_token')
    .eq('tenant_id', shop!.id).neq('kind', 'pos_sale').single();
  expect(order, 'the order is saved').toBeTruthy();
  expect(Number(order!.paid_amount), 'the deposit is on the order').toBeCloseTo(300, 2);
  const { data: lines } = await db().from('order_items').select('attributes').eq('order_id', order!.id);
  expect((lines ?? []).map((l) => (l.attributes as { garment_type?: string } | null)?.garment_type).sort(), 'an abaya and an evening dress')
    .toEqual(['عباية', 'فستان سهرة']);
  if (await party(page).getByRole('button', { name: 'لاحقاً' }).isVisible().catch(() => false)) await party(page).getByRole('button', { name: 'لاحقاً' }).click();
  const saved = page.getByRole('region', { name: 'حُفظ الطلب' });
  await expect(saved.locator('[data-order-saved-invoice], [data-saved-document]').first(), 'the order\'s invoice after it').toBeVisible({ timeout: 30_000 });
  found.push(...await mensWords('الفاتورة', saved));
  await page.screenshot({ path: `${SHOTS}/7-invoice.png` });

  // 10. Salem opens, in the women's words.
  await page.goto('/orders');
  await page.getByRole('button', { name: 'اسأل سالم' }).first().click();
  const salem = page.getByRole('dialog', { name: 'سالم' });
  await expect(salem).toBeVisible({ timeout: 20_000 });
  found.push(...await mensWords('سالم', salem));
  await page.screenshot({ path: `${SHOTS}/8-salem.png` });
  await page.keyboard.press('Escape');

  // 11. The order's details and its work card (the measurements sheet).
  await page.getByRole('button', { name: 'التفاصيل' }).first().click();
  const details = page.getByRole('dialog', { name: /تفاصيل الطلب/ });
  await expect(details).toBeVisible({ timeout: 20_000 });
  found.push(...await mensWords('تفاصيل الطلب', details));
  await details.getByRole('button', { name: 'طباعة بطاقة العمل' }).click();
  await page.waitForTimeout(2_000);
  found.push(...await mensWords('بطاقة العمل', page.locator('body')));
  await page.screenshot({ path: `${SHOTS}/9-work-card.png` });
  await page.keyboard.press('Escape');

  // 12. The tracking page, as the customer opens it.
  const customer = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await customer.goto(`/track/${order!.tracking_token}`);
  // The tracking page names the shop, not the customer (OrderTracking.tsx shows shop_name only).
  await expect(customer.getByRole('heading', { name: shop!.name })).toBeVisible({ timeout: 30_000 });
  found.push(...await mensWords('التتبع', customer.locator('body')));
  await customer.screenshot({ path: `${SHOTS}/10-tracking.png` });
  await customer.context().close();

  // 13. Handed over: the rest is taken in the same window.
  const { data: stages } = await db().from('vertical_workflow_stages').select('stage_key, label_ar, phase').eq('vertical_key', 'womens_tailoring').order('sort');
  const first = stages![0].label_ar as string;
  const delivered = stages!.find((s) => s.phase === 'delivered')!;
  await page.goto('/orders');
  await page.getByRole('button', { name: 'التفاصيل' }).first().click();
  await details.getByRole('button', { name: first }).click();
  await page.getByRole('option', { name: delivered.label_ar as string }).click();
  const pay = page.getByRole('dialog', { name: 'استكمال الدفع' });
  await expect(pay.getByRole('textbox', { name: 'المبلغ المدفوع الآن' })).toHaveValue(String(Number(order!.remaining_amount)));
  await pay.getByRole('button', { name: 'تأكيد الدفع والاستلام' }).click();
  await expect(pay).toBeHidden({ timeout: 20_000 });
  await expect.poll(async () => (await db().from('orders').select('status_key, remaining_amount').eq('id', order!.id).single()).data,
    { timeout: 20_000, message: 'delivered, nothing owed' }).toMatchObject({ status_key: delivered.stage_key });
  const { data: after } = await db().from('orders').select('remaining_amount').eq('id', order!.id).single();
  expect(Number(after!.remaining_amount), 'nothing owed').toBeCloseTo(0, 2);
  await page.screenshot({ path: `${SHOTS}/11-delivered.png` });

  expect(found, 'no men\'s word where a women\'s workshop should read the piece').toEqual([]);
  await page.context().close();
});
