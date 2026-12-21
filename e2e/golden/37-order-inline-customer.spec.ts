import { expect, test, type Locator, type Page } from '@playwright/test';
import { expectNoPageScroll } from './fitGuard';
import { signIn } from './helpers';

// seen-order-inline-customer-task.md, item 1: «عميل جديد» is the customer's own box on the order's page, no window --
// at 1366x657 one line, at 390x844 two; nothing scrolls, and «مؤسسة؟»'s fields open under the box, whole on screen.
// Nothing is saved here (× goes back to the search); the whole path, to «حفظ الطلب», is 05-tailoring-order.
const whole = async (page: Page, el: Locator, what: string) => {
  const box = (await el.boundingBox())!;
  const { width, height } = page.viewportSize()!;
  expect(box, `${what}: shown`).toBeTruthy();
  expect([box.x >= 0, box.y >= 0, box.x + box.width <= width + 1, box.y + box.height <= height + 1], `${what}: whole on screen (${JSON.stringify(box)})`).toEqual([true, true, true, true]);
};

for (const [width, height] of [[1366, 657], [390, 844]] as const) {
  test(`${width}x${height}: «عميل جديد» in the customer's box, «مؤسسة؟» under it, nothing scrolling`, async ({ browser }) => {
    test.setTimeout(90_000);
    const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
    await signIn(page, 'owner');
    await page.goto('/orders/new?from=orders', { waitUntil: 'domcontentloaded' });
    const search = page.getByRole('combobox', { name: 'العميل' });
    await search.fill('0551234567');
    await page.getByRole('option', { name: /كعميل جديد|^عميل جديد$/ }).first().click();

    const box = page.getByRole('group', { name: 'عميل جديد' });
    await expect(page.getByRole('dialog'), 'no window').toHaveCount(0);
    await expect(box.getByRole('textbox', { name: 'الاسم' }), 'the cursor in the name').toBeFocused();
    await expect(box.getByRole('textbox', { name: 'رقم الجوال' }), 'the digits typed are the mobile').toHaveValue('0551234567');
    for (const el of [box.getByRole('textbox', { name: 'الاسم' }), box.getByRole('textbox', { name: 'رقم الجوال' }), box.getByRole('button', { name: 'مؤسسة؟' }), box.getByRole('button', { name: 'إضافة' }), box.getByRole('button', { name: 'إلغاء العميل الجديد' })]) {
      await whole(page, el, `${width}: ${await el.getAttribute('aria-label') ?? await el.textContent()}`);
    }
    // One line on a computer: the name, the mobile and «إضافة» side by side; two on a phone.
    const [name, add] = [await box.getByRole('textbox', { name: 'الاسم' }).boundingBox(), await box.getByRole('button', { name: 'إضافة' }).boundingBox()];
    if (width >= 900) expect(Math.abs(name!.y + name!.height / 2 - (add!.y + add!.height / 2)), 'one line').toBeLessThanOrEqual(4);
    else expect(add!.y, 'two lines: «إضافة» under the name').toBeGreaterThan(name!.y + name!.height - 1);
    await expectNoPageScroll(page, `${width}: the new customer's box`);
    await whole(page, page.locator('[data-order-save]').first(), `${width}: «حفظ الطلب»`);

    await box.getByRole('button', { name: 'مؤسسة؟' }).click();
    const org = page.locator('[data-inline-customer-org]');
    await expect(page.getByRole('dialog'), '«مؤسسة؟»: no window either').toHaveCount(0);
    await whole(page, org, `${width}: «مؤسسة؟»'s fields`);
    await expectNoPageScroll(page, `${width}: «مؤسسة؟» open`);
    await page.getByLabel('اسم المنشأة').fill('مؤسسة التجربة');
    await page.getByLabel('اسم المنشأة').press('Escape');
    await expect(org, 'Esc closes them').toHaveCount(0);
    await expect(page.locator('[data-tailoring-order-form]'), 'and the order stays').toBeVisible();

    await box.getByRole('button', { name: 'إلغاء العميل الجديد' }).click();
    await expect(box).toHaveCount(0);
    await expect(search, '× is the search again, with what was typed').toHaveValue('0551234567');
    await page.context().close();
  });
}
