import { expect, test, type Page } from '@playwright/test';
import { CUSTOMER } from './fixtures';
import { FIT_SIZES, expectNoPageScroll } from './fitGuard';
import { signIn } from './helpers';

// seen-quick-start-and-no-scroll-order-task.md, phases 3 and 5: the new order is the window's
// height at the task's eight sizes -- the page scrolls neither way, «تأكيد وإنشاء الطلب» is whole
// on screen, nothing sits under the bar, and with five pieces only the list of pieces scrolls.
const ORDER_URL = `/orders/new?from=orders&customerId=${CUSTOMER.id}`;

type Fit = { save: [number, number]; bar: [number, number]; inner: number; side: [number, number] | null; rows: [number, number] | null; money: [number, number] | null };
const fit = (page: Page) => page.evaluate((): Fit => {
  const form = document.querySelector('[data-tailoring-order-form]')!;
  const box = (e: Element | null): [number, number] | null => { if (!e) return null; const r = e.getBoundingClientRect(); return r.height ? [Math.round(r.top), Math.round(r.bottom)] : null; };
  const span = (e: HTMLElement | null): [number, number] | null => (e && e.clientHeight ? [e.scrollHeight, e.clientHeight] : null);
  return {
    save: box(form.querySelector('[data-order-actions] button[type=submit]'))!, bar: box(form.querySelector('[data-order-actions]'))!, inner: window.innerHeight,
    side: span(form.querySelector('[data-order-side]')), rows: span(form.querySelector('[data-order-rows]')), money: box(form.querySelector('[data-order-money]')),
  };
});

async function expectFits(page: Page, what: string) {
  await expectNoPageScroll(page, what);
  const m = await fit(page);
  expect(m.save[0], `${what}: «تأكيد» starts on screen`).toBeGreaterThanOrEqual(0);
  expect(m.save[1], `${what}: «تأكيد» ends on screen (${m.save[1]} of ${m.inner})`).toBeLessThanOrEqual(m.inner);
  expect(Math.abs(m.inner - m.bar[1]), `${what}: the bar is on the bottom edge`).toBeLessThanOrEqual(1);
  // What is not the list has no scroll of its own, and ends above the bar.
  if (m.side) expect(m.side[0], `${what}: the money column scrolls (${m.side[0]} of ${m.side[1]})`).toBeLessThanOrEqual(m.side[1] + 1);
  if (m.money) expect(m.money[1], `${what}: the money ends under the bar (${m.money[1]}, bar ${m.bar[0]})`).toBeLessThanOrEqual(m.bar[0] + 1);
  return m;
}

for (const [width, height] of FIT_SIZES) {
  test(`${width}x${height}: the new order fits the window; with five pieces only their list scrolls`, async ({ browser }) => {
    test.setTimeout(120_000);
    const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
    await signIn(page, 'owner');
    await page.goto(ORDER_URL, { waitUntil: 'domcontentloaded' });
    const form = page.locator('[data-tailoring-order-form]');
    await expect(form.locator('[data-order-row]').first()).toBeVisible({ timeout: 20_000 });
    const phone = width < 900;
    const tab = (name: 'pieces' | 'pay') => form.locator(`[data-order-tabs] [data-tab="${name}"]`);

    // One piece: the customer, the pieces and the bar together; on a computer the delivery and the money too.
    await expectFits(page, 'one piece');
    await expect(form.getByRole('group', { name: 'العميل' })).toBeVisible();
    await expect(form.getByRole('button', { name: 'تأكيد وإنشاء الطلب' })).toBeVisible();
    if (phone) {
      await expect(tab('pieces')).toHaveAttribute('aria-pressed', 'true');
      await expect(form.locator('[data-order-money]')).toBeHidden();
    } else {
      await expect(form.locator('[data-order-tabs]')).toHaveCount(0);
      await expect(form.locator('[data-order-money]')).toBeVisible();
      await expect(form.getByRole('button', { name: /اختر التاريخ/ })).toBeVisible();
    }

    // Five pieces: the page still does not scroll; the list does.
    const add = form.getByRole('button', { name: 'تفصيل جديد' });
    for (let i = 0; i < 4; i++) await add.click();
    await expect(form.locator('[data-order-row]')).toHaveCount(5);
    const five = await expectFits(page, 'five pieces');
    expect(five.rows, 'the list of pieces is on screen').not.toBeNull();
    expect(five.rows![0], `the list holds its pieces by scrolling (${five.rows![0]} of ${five.rows![1]})`).toBeGreaterThanOrEqual(five.rows![1]);
    await expect(form.locator('[data-order-rows]')).toHaveCSS('overflow-y', 'auto');

    if (phone) {
      // «التسليم والدفع»: its own tab, filling the screen without a scroll, the bar still there.
      await tab('pay').click();
      await expect(form.locator('[data-order-money]')).toBeVisible();
      await expect(form.locator('[data-order-rows]')).toBeHidden();
      await expect(form.getByRole('button', { name: /اختر التاريخ/ })).toBeVisible();
      await expectFits(page, '«التسليم والدفع»');
      // «تأكيد» with a field missing in the other tab opens that tab and marks the field.
      await form.getByRole('button', { name: /اختر التاريخ/ }).click();
      await page.getByRole('button', { name: 'اليوم' }).click();
      await form.getByRole('button', { name: 'تأكيد وإنشاء الطلب' }).click();
      await expect(tab('pieces')).toHaveAttribute('aria-pressed', 'true');
      await expect(form.locator('[data-order-rows] [aria-invalid="true"]').first()).toBeVisible();
      await expectFits(page, 'after «تأكيد» with fields missing');
    }
    await page.context().close();
  });
}

// Question 4: the sidebar folds to its icons while the order is open and comes back as it was;
// what the person saved is not touched.
test('the sidebar folds on the new order and returns after it; the saved choice is unchanged', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 657 });
  await signIn(page, 'owner');
  await page.goto('/orders', { waitUntil: 'domcontentloaded' });
  const aside = page.locator('aside').first();
  await expect(page.locator('#tour-orders-tabs')).toBeVisible({ timeout: 20_000 });
  const wide = (await aside.boundingBox())!.width;
  expect(wide, 'the sidebar is open on «الطلبات»').toBeGreaterThan(200);
  const saved = await page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => /^seen_sidebar_choice_/.test(k)).sort()));

  await page.goto(ORDER_URL, { waitUntil: 'domcontentloaded' });
  await expect(page.locator('[data-tailoring-order-form] [data-order-row]').first()).toBeVisible({ timeout: 20_000 });
  expect((await aside.boundingBox())!.width, 'folded to its icons on the order').toBeLessThan(120);
  expect(await page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => /^seen_sidebar_choice_/.test(k)).sort())), 'nothing saved changed').toBe(saved);

  await page.locator('[data-tailoring-order-form]').getByRole('button', { name: 'إلغاء', exact: true }).click();
  await expect(page.locator('#tour-orders-tabs')).toBeVisible({ timeout: 20_000 });
  await expect.poll(async () => (await aside.boundingBox())!.width, { message: 'back as it was' }).toBe(wide);
});

// Phase 3 item 5 (question 5): the notes are one press away, in a window; Esc closes the window and
// not the order, the button says there are notes, and what was typed is still there.
test('the notes are a press away in a window, and stay as typed', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 657 });
  await signIn(page, 'owner');
  await page.goto(ORDER_URL, { waitUntil: 'domcontentloaded' });
  const form = page.locator('[data-tailoring-order-form]');
  await expect(form.locator('[data-order-row]').first()).toBeVisible({ timeout: 20_000 });
  await form.getByRole('button', { name: 'ملاحظات', exact: true }).click();
  const notes = page.getByRole('dialog', { name: 'ملاحظات عامة' });
  await notes.locator('#order-notes').fill('بدون جيب جانبي');
  await page.keyboard.press('Escape'); // Esc closes the window, not the order
  await expect(notes).toBeHidden();
  await expect(form).toBeVisible();
  await expect(form.getByRole('button', { name: /^ملاحظات: / }), 'the button says there are notes').toBeVisible();
  // Reopened: what was typed is still there.
  await form.getByRole('button', { name: /^ملاحظات/ }).click();
  await expect(page.locator('#order-notes')).toHaveValue('بدون جيب جانبي');
  await page.getByRole('dialog', { name: 'ملاحظات عامة' }).getByRole('button', { name: 'تم', exact: true }).click();
  await expectFits(page, 'after the notes window');
});
