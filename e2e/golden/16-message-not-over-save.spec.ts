import { expect, test } from '@playwright/test';
import { chooseOrderCustomer, signIn } from './helpers';
import { CUSTOMER } from './fixtures';

// Golden path 16 (seen-full-live-audit-2026-12-02-task.md, T4): the message of
// a failed save never covers the save button. It used to sit at the bottom of
// the screen, on top of «تأكيد وإنشاء الطلب» (and of «إتمام الإعداد»): the
// person had to wait for it to go before pressing again.

for (const width of [390, 1280]) {
  test(`${width}px: the "complete these fields" message does not cover «تأكيد وإنشاء الطلب»`, async ({ browser }) => {
    test.setTimeout(90_000);
    const page = await (await browser.newContext({ viewport: { width, height: 800 } })).newPage();
    await signIn(page, 'owner');
    await page.goto('/orders');
    if (width < 1024) {
      // The phone (seen-mobile-first-task.md): «جديد» in the bottom bar, then «طلب جديد».
      await page.getByRole('navigation', { name: 'التنقل' }).getByRole('button', { name: 'جديد' }).click();
      await page.getByRole('dialog', { name: 'جديد' }).getByRole('button', { name: /طلب جديد/ }).click();
    } else await page.getByText('إنشاء طلب جديد').first().click();
    const form = await chooseOrderCustomer(page, CUSTOMER.name); // the customer first; the date, the cloth and the price are still missing
    const save = form.getByRole('button', { name: 'تأكيد وإنشاء الطلب' });
    await save.scrollIntoViewIfNeeded();
    await save.click();

    const message = page.getByRole('alert').filter({ hasText: 'يرجى إكمال الحقول التالية' });
    await expect(message).toBeVisible();
    const m = (await message.boundingBox())!;
    const b = (await save.boundingBox())!;
    const overlap = m.x < b.x + b.width && b.x < m.x + m.width && m.y < b.y + b.height && b.y < m.y + m.height;
    expect(overlap, `message ${JSON.stringify(m)} over button ${JSON.stringify(b)}`).toBe(false);

    // It stays until closed by hand, and the button under it is still pressable.
    await page.waitForTimeout(6_500);
    await expect(message).toBeVisible();
    await message.getByRole('button', { name: 'إغلاق' }).click();
    await expect(message).toBeHidden();
    await page.context().close();
  });
}
