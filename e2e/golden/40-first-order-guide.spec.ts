import { expect, test, type Page } from '@playwright/test';
import { signUpTrial, trialEmail } from './trialShop';

// Golden path 40 (seen-first-order-guide-task.md): a new shop's owner on «الوصول السريع» is walked from «طلب جديد»
// through the order -- a new customer («مبروك! أضفت أول عميل», and the guide goes on), the piece with the customer's
// fabric, the measurements («التالي»: this shop requires none), the price, the date, the payment («التالي»), «حفظ
// الطلب» -- to «مبروك! أول طلب في سين», and the guide is gone, also on the next visit. Each step moves on when it
// is done, not before; on the phone the guide opens the step's tab and its card is at the bottom, above the tab bar.
// Shots in golden-screens/first-order-guide (artifact golden-screens).

const SHOTS = 'golden-screens/first-order-guide';
const guide = (page: Page) => page.locator('[data-first-order-guide]');
const party = (page: Page) => page.locator('[data-celebration]');

async function atStep(page: Page, key: string, n: number) {
  await expect(guide(page)).toHaveAttribute('data-first-order-guide', key, { timeout: 20_000 });
  await expect(guide(page)).toContainText(`الخطوة ${n} من 8`);
}
async function tabOpen(page: Page, phone: boolean, tab: string) {
  if (phone) await expect(page.locator(`[data-order-tabs] [data-tab="${tab}"]`), `the guide opened «${tab}»`).toHaveAttribute('aria-pressed', 'true');
}
const noSideScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

for (const [label, width, height] of [['desktop', 1366, 768], ['phone', 390, 844]] as const) {
  test(`${label}: «دليل أول طلب» from «طلب جديد» to the first order saved`, async ({ browser }) => {
    test.setTimeout(240_000);
    const phone = label === 'phone';
    const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
    await signUpTrial(page, trialEmail(`guide-${label}`), 'فهد صاحب المحل');

    // 1: «طلب جديد», framed; no «التالي» on a step that is not optional.
    await atStep(page, 'new_order', 1);
    await expect(page.locator('[data-guide-frame]')).toBeVisible();
    await expect(guide(page).getByRole('button', { name: 'التالي' })).toHaveCount(0);
    expect(await noSideScroll(page), `${label}: nothing sideways`).toBe(true);
    if (phone) {
      // At the bottom, just above the tab bar (z-40), which would cover «تخطي الدليل». Read once it has settled:
      // the card glides (200ms) when its place changes.
      await expect(async () => {
        const card = (await guide(page).boundingBox())!;
        const bar = (await page.locator('[data-mobile-tabbar]').boundingBox())!;
        expect(card.y + card.height, 'phone: the card above the tab bar').toBeLessThanOrEqual(bar.y + 1);
        expect(card.y + card.height, 'phone: the card at the bottom').toBeGreaterThan(bar.y - 40);
        expect(card.width, 'phone: the screen\'s width').toBeGreaterThan(width - 30);
      }).toPass({ timeout: 5_000 });
    }
    await page.screenshot({ path: `${SHOTS}/${label}-1-new-order.png` });
    await page.locator('[data-tool="new_order"]').first().click();
    await expect(page).toHaveURL(/\/orders\/new/);

    // 2: the customer -- a new one, in the customer's own box.
    await atStep(page, 'customer', 2);
    await page.screenshot({ path: `${SHOTS}/${label}-2-customer.png` });
    const form = page.getByRole('region', { name: 'إنشاء طلب جديد' });
    await form.getByRole('combobox', { name: 'العميل' }).fill('0551239876');
    await page.getByRole('option', { name: /كعميل جديد|^عميل جديد$/ }).first().click();
    const box = page.getByRole('group', { name: 'عميل جديد' });
    await box.getByRole('textbox', { name: 'الاسم' }).fill('أول عميل');
    await box.getByRole('button', { name: 'إضافة' }).click();
    await expect(party(page)).toHaveAttribute('data-celebration', 'first_customer', { timeout: 20_000 });
    await expect(party(page).getByRole('button', { name: 'طلب جديد' }), 'on the order already: no «طلب جديد»').toHaveCount(0);

    // 3: the piece and its fabric; the guide went on under «مبروك».
    await atStep(page, 'piece', 3);
    await tabOpen(page, phone, 'pieces');
    await page.screenshot({ path: `${SHOTS}/${label}-3-piece-with-first-customer.png` });
    await party(page).getByRole('button', { name: 'لاحقاً' }).click();
    await form.getByRole('button', { name: 'اختر قماش...' }).click();
    await page.getByRole('option', { name: /قماش خارجي/ }).first().click();

    // 4: the measurements -- not required in this shop: «التالي».
    await atStep(page, 'measure', 4);
    await tabOpen(page, phone, 'measures');
    await guide(page).getByRole('button', { name: 'التالي' }).click();

    // 5: the price.
    await atStep(page, 'price', 5);
    await tabOpen(page, phone, 'pieces');
    await form.getByRole('textbox', { name: 'سعر القطعة' }).fill('200');

    // 6: the delivery date.
    await atStep(page, 'when', 6);
    await tabOpen(page, phone, 'pay');
    await form.getByRole('button', { name: /اختر التاريخ/ }).click();
    await page.getByRole('button', { name: 'اليوم' }).click();

    // 7: the payment (optional): «التالي».
    await atStep(page, 'money', 7);
    await page.screenshot({ path: `${SHOTS}/${label}-4-money.png` });
    await guide(page).getByRole('button', { name: 'التالي' }).click();

    // 8: «حفظ الطلب»; on the phone the card leaves the bottom bar to it.
    await atStep(page, 'save', 8);
    await expect(guide(page).getByRole('button', { name: 'التالي' })).toHaveCount(0);
    if (phone) {
      // Once it has settled: the card glides (200ms) from the bottom to the top for this step.
      await expect(async () => {
        const [card, save] = [(await guide(page).boundingBox())!, (await page.locator('[data-order-save]').first().boundingBox())!];
        expect(card.y + card.height, 'the card does not cover «حفظ الطلب»').toBeLessThanOrEqual(save.y);
      }).toPass({ timeout: 5_000 });
    }
    await page.screenshot({ path: `${SHOTS}/${label}-5-save.png` });
    await page.locator('[data-order-save]').first().click();

    // Saved: «مبروك! أول طلب في سين», and the guide is over.
    await expect(party(page)).toHaveAttribute('data-celebration', 'first_order', { timeout: 30_000 });
    await expect(party(page)).toContainText('مبروك! أول طلب في سين');
    await expect(guide(page)).toHaveCount(0);
    await page.screenshot({ path: `${SHOTS}/${label}-6-first-order.png` });

    // Not by itself again.
    await page.goto('/start');
    await expect(page.locator('[data-tool="new_order"]').first()).toBeVisible({ timeout: 20_000 });
    await page.waitForTimeout(2_000);
    await expect(guide(page)).toHaveCount(0);
    await page.context().close();
  });
}
