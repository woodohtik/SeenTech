import { expect, test, type Page } from '@playwright/test';
import { db } from './db';
import { chooseOrderCustomer, orderTab } from './helpers';
import { signUpTrial, skipFirstOrderGuide, trialEmail } from './trialShop';

// Golden path 39 (seen-first-time-celebrations-task.md): a new shop's first customer shows «مبروك! أضفت أول
// عميل» with «طلب جديد»; that opens the order, and its save shows «مبروك! أول طلب في سين». Once per shop:
// a second customer, a reload, nothing again. The card is no window: the page under it keeps working.
// On a computer and on a phone, each with a shop of its own (the shots go to golden-screens/celebrations).

const SHOTS = 'golden-screens/celebrations';
const card = (page: Page) => page.locator('[data-celebration]');

async function addCustomer(page: Page, name: string, phone: string) {
  await page.goto('/customers/new');
  const form = page.locator('form[data-customer-form]');
  await form.getByLabel(/الاسم الكامل/).fill(name);
  await form.getByLabel(/رقم الهاتف/).fill(phone);
  await form.getByRole('button', { name: 'حفظ', exact: true }).click();
}

async function saveOrderFor(page: Page, customer: string) {
  const form = await chooseOrderCustomer(page, customer);
  await orderTab(form, 'pay');
  await form.getByRole('button', { name: /اختر التاريخ/ }).click();
  await page.getByRole('button', { name: 'اليوم' }).click();
  await orderTab(form, 'pieces');
  await form.getByRole('button', { name: 'اختر قماش...' }).click();
  await page.getByRole('option', { name: /قماش خارجي/ }).first().click();
  await form.getByRole('textbox', { name: 'سعر القطعة' }).fill('200');
  await form.getByRole('button', { name: 'حفظ الطلب' }).click();
}

const noSideScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

for (const [label, width, height] of [['desktop', 1366, 768], ['phone', 390, 844]] as const) {
  test(`${label}: the first customer, then the first order, each «مبروك» once`, async ({ browser }) => {
    test.setTimeout(240_000);
    const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
    const shop = await signUpTrial(page, trialEmail(`celebrate-${label}`), 'سعد صاحب المحل');
    await skipFirstOrderGuide(page); // the guide with «مبروك» is 40-first-order-guide

    await addCustomer(page, 'أول عميل', '0501112233');
    await expect(card(page)).toHaveAttribute('data-celebration', 'first_customer', { timeout: 20_000 });
    await expect(card(page)).toContainText('مبروك! أضفت أول عميل');
    await expect(card(page)).toContainText('الخطوة الجاية: سوّ له أول طلب.');
    await expect(page.getByRole('dialog'), 'no window: the page keeps working').toHaveCount(0);
    expect(await noSideScroll(page), `${label}: nothing sideways`).toBe(true);
    const box = (await card(page).boundingBox())!;
    expect(box.x >= 0 && box.x + box.width <= width + 1, `${label}: the card whole across the screen`).toBe(true);
    if (label === 'phone') {
      const [act, later] = [await card(page).getByRole('button', { name: 'طلب جديد' }).boundingBox(), await card(page).getByRole('button', { name: 'لاحقاً' }).boundingBox()];
      expect(later!.y, 'phone: the buttons one under the other').toBeGreaterThan(act!.y + act!.height - 1);
    }
    await page.screenshot({ path: `${SHOTS}/${label}-1-first-customer.png` });

    await card(page).getByRole('button', { name: 'طلب جديد' }).click();
    await expect(page).toHaveURL(/\/orders\/new/);
    await expect(card(page)).toHaveCount(0);

    await saveOrderFor(page, 'أول عميل');
    await expect(card(page)).toHaveAttribute('data-celebration', 'first_order', { timeout: 30_000 });
    await expect(card(page)).toContainText('مبروك! أول طلب في سين');
    expect(await noSideScroll(page), `${label}: nothing sideways with the order's card`).toBe(true);
    await page.screenshot({ path: `${SHOTS}/${label}-2-first-order.png` });

    const { data: seen } = await db().from('tenant_milestones').select('key').eq('tenant_id', shop.id);
    expect((seen ?? []).map((r) => r.key).sort(), 'the shop keeps what it has seen').toEqual(['first_customer', 'first_order']);

    // Once per shop: a reload and a second customer show nothing again.
    await page.reload();
    await addCustomer(page, 'عميل ثاني', '0502223344');
    await expect(page).toHaveURL(/\/customers$/, { timeout: 20_000 });
    await page.waitForTimeout(2_000);
    await expect(card(page), 'the second customer: no card').toHaveCount(0);
    await page.context().close();
  });
}
