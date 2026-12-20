import { expect, test } from '@playwright/test';
import { CUSTOMER } from './fixtures';
import { expectNoPageScroll } from './fitGuard';
import { signIn } from './helpers';

// Golden path 36 (seen-order-notes-photos-visible-task.md): the two notes and the photos are on the order's page,
// under the payment box, at every size of the task's table -- a line each with its title from a window of 800px
// on a computer (700px on a phone), one shared line under it -- and with them the payment's column does not
// scroll and «حفظ الطلب» is on screen. Under 900px they are in «الدفع».

const ORDER_URL = `/orders/new?from=orders&customerId=${CUSTOMER.id}`;
const SIZES: ReadonlyArray<readonly [number, number, 'tall' | 'compact']> = [
  [1920, 1080, 'tall'], [1440, 900, 'tall'], [1366, 657, 'compact'], [1280, 720, 'compact'], [1180, 700, 'compact'],
  [390, 844, 'tall'], [360, 640, 'compact'],
];

for (const [width, height, shape] of SIZES) {
  test(`${width}x${height}: the notes and the photos under the payment, ${shape}, nothing scrolls`, async ({ browser }) => {
    test.setTimeout(90_000);
    const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
    await signIn(page, 'owner');
    await page.goto(ORDER_URL, { waitUntil: 'domcontentloaded' });
    const form = page.locator('[data-tailoring-order-form]');
    await expect(form.locator('[data-order-piece-card]').first()).toBeVisible({ timeout: 20_000 });
    if (width < 900) await form.locator('[data-order-tabs] [data-tab="pay"]').click();

    const panel = form.locator('[data-order-notes-panel]');
    await expect(panel).toBeVisible();
    await expect(panel).toHaveAttribute('data-order-notes-panel', shape);
    await expect(panel.getByRole('textbox', { name: 'ملاحظة للمشغل' })).toBeVisible();
    await expect(panel.getByRole('textbox', { name: 'ملاحظة للعميل' })).toBeVisible();
    if (shape === 'tall') await expect(panel.getByRole('button', { name: 'إرفاق صورة' })).toBeVisible();
    else await expect(panel.getByRole('button', { name: /^الصور \(\d+\)$/ })).toBeVisible();

    // Right under the payment box, and before the save.
    const order = await form.evaluate((f) => {
      const money = f.querySelector('[data-order-money]'); const notes = f.querySelector('[data-order-notes-panel]');
      return !!(money && notes && money.compareDocumentPosition(notes) & Node.DOCUMENT_POSITION_FOLLOWING);
    });
    expect(order, 'the notes come after the payment').toBe(true);

    await expectNoPageScroll(page, `${width}x${height}`);
    const m = await page.evaluate(() => {
      const side = [...document.querySelectorAll<HTMLElement>('[data-order-side]')].find((e) => e.offsetParent);
      const save = [...document.querySelectorAll<HTMLElement>('[data-order-save]')].find((e) => e.offsetParent)!.getBoundingClientRect();
      const notes = document.querySelector('[data-order-notes-panel]')!.getBoundingClientRect();
      return { side: side ? [side.scrollHeight, side.clientHeight] : null, save: [save.top, save.bottom], notes: [notes.top, notes.bottom], inner: innerHeight };
    });
    if (m.side) expect(m.side[0], `the payment's column scrolls (${m.side[0]} of ${m.side[1]})`).toBeLessThanOrEqual(m.side[1] + 1);
    expect(m.save[0], '«حفظ الطلب» starts on screen').toBeGreaterThanOrEqual(0);
    expect(m.save[1], `«حفظ الطلب» ends on screen (${m.save[1]} of ${m.inner})`).toBeLessThanOrEqual(m.inner);
    expect(m.notes[1], 'the notes are on screen').toBeLessThanOrEqual(m.inner);
    await page.context().close();
  });
}
