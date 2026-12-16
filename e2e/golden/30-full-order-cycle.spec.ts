import { expect, test, type Locator, type Page } from '@playwright/test';
import { db } from './db';
import { CUSTOMER, FABRIC, SHOP, STAFF } from './fixtures';
import { chooseOrderCustomer, orderTab, signIn } from './helpers';

// Golden path 30 (seen-full-live-test-2026-12-13-task.md, phase 4 item 2): an order's whole life with its money.
// 50 in cash when it is made, ready, then handed over with the rest by card. The invoice says both ways
// («نقدي 50.00 + شبكة …», م1); the drawer takes the 50 only (the card is not cash); and the save, from the press
// to the invoice on the screen, is under 3 seconds (س1). Checked in the database.

test.use({ viewport: { width: 1366, height: 768 } });

const DEPOSIT = 50;
const SAVE_BUDGET_MS = 3_000;

const openShift = async (): Promise<string | null> => {
  const { data } = await db().from('shifts').select('id').eq('tenant_id', SHOP.tenantId).eq('staff_id', STAFF.owner.staffId).eq('status', 'open');
  return data?.[0]?.id ?? null;
};
/** The cash taken into a shift, from its payments (get_shift_cash_balance answers the shop's own people only). */
const cashTaken = async (shiftId: string): Promise<number> => {
  const { data, error } = await db().from('payments').select('amount').eq('tenant_id', SHOP.tenantId).eq('shift_id', shiftId).eq('method', 'cash');
  if (error) throw new Error(`payments: ${JSON.stringify(error)}`);
  return (data ?? []).reduce((sum, p) => sum + Number(p.amount), 0);
};
/** Presses `target` if it shows within `ms` (a window that only some shops get). */
const pressIfShown = async (target: Locator, ms = 4_000): Promise<void> => {
  if (await target.waitFor({ timeout: ms }).then(() => true, () => false)) await target.click();
};
/** The order-save marks (tailoringOrderService.markOrderSave), ms from the page's start. */
const saveMarks = (page: Page) => page.evaluate(() => {
  const at = (step: string) => performance.getEntriesByName(`seen-order:${step}`).at(-1)?.startTime ?? null;
  return { start: at('start'), created: at('created'), shown: at('invoice_shown') };
});

test('an order paid 50 in cash, ready, handed over with the rest by card: the invoice, the drawer, the save time', async ({ page }) => {
  test.setTimeout(180_000);
  const startedAt = new Date().toISOString();
  await signIn(page, 'owner');

  // The owner's shift, opened first so the save is timed alone.
  if (!(await openShift())) {
    await page.goto('/sales');
    const confirm = page.getByRole('button', { name: 'تأكيد وفتح الوردية' });
    await page.getByRole('button', { name: 'نقطة البيع (POS)' }).first().click();
    await confirm.waitFor({ timeout: 8_000 }).catch(() => page.getByRole('button', { name: 'بيع جديد' }).click());
    await confirm.click();
    await expect.poll(openShift, { message: 'the shift is open' }).toBeTruthy();
  }
  const shiftId = (await openShift())!;
  const cashBefore = await cashTaken(shiftId);

  // The order: the customer, today, the cloth, 150, and 50 paid now in cash.
  await page.goto('/orders');
  await page.getByText('إنشاء طلب جديد').first().click();
  const form = await chooseOrderCustomer(page, CUSTOMER.name);
  await orderTab(form, 'pay');
  await form.getByRole('button', { name: /اختر التاريخ/ }).click();
  await page.getByRole('button', { name: 'اليوم' }).click();
  await orderTab(form, 'pieces');
  await form.getByRole('button', { name: 'اختر قماش...' }).click();
  await page.getByRole('option', { name: new RegExp(FABRIC.name) }).first().click();
  await form.getByRole('textbox', { name: 'سعر القطعة' }).fill('150');
  await orderTab(form, 'pay');
  await form.getByRole('textbox', { name: 'المدفوع الآن' }).fill(String(DEPOSIT));
  await form.locator('[data-paid-with]').getByRole('button', { name: 'نقدي', exact: true }).click();

  await form.getByRole('button', { name: 'حفظ الطلب' }).click();
  const saved = page.getByRole('region', { name: 'حُفظ الطلب' });
  await expect(saved).toBeVisible({ timeout: 20_000 });
  // س1: from the press to the invoice on the screen (or to the saved order, for a shop with no invoice yet).
  await expect.poll(async () => { const m = await saveMarks(page); return m.shown ?? m.created; }, { timeout: 20_000, message: 'the save is marked' }).not.toBeNull();
  const marks = await saveMarks(page);
  const took = (marks.shown ?? marks.created)! - marks.start!;
  console.log(`[order cycle] save: ${JSON.stringify(marks)} -> ${Math.round(took)}ms`);
  expect(took, `the save took ${Math.round(took)}ms`).toBeLessThan(SAVE_BUDGET_MS);
  await saved.getByRole('button', { name: 'تم', exact: true }).click();

  const { data: orders } = await db().from('orders').select('id, order_number, total_amount, paid_amount, remaining_amount, status')
    .eq('tenant_id', SHOP.tenantId).eq('customer_id', CUSTOMER.id).eq('kind', 'tailoring').gte('created_at', startedAt).order('created_at', { ascending: false }).limit(1);
  expect(orders, 'the order is saved').toHaveLength(1);
  const order = orders![0];
  expect(Number(order.paid_amount), 'the 50 is on the order').toBeCloseTo(DEPOSIT, 2);
  const rest = Number(order.total_amount) - DEPOSIT;
  expect(rest, 'something is still owed').toBeGreaterThan(0);
  await expect.poll(() => cashTaken(shiftId), { message: 'the 50 is in the drawer' }).toBeCloseTo(cashBefore + DEPOSIT, 2);

  // Ready (a shop that takes components at cutting, or a guard on missing measurements, may ask first).
  await page.getByPlaceholder('ابحث برقم الطلب أو اسم العميل...').fill(String(order.order_number));
  await page.getByRole('button', { name: 'التفاصيل' }).first().click();
  const details = page.getByRole('dialog', { name: 'تفاصيل الطلب' });
  // The customer's phone, read for the orders shown (staging, 16 December: the read was refused and it was «—»).
  await expect(details.locator('a[href^="tel:"]'), "the customer's phone").toContainText(CUSTOMER.phone);
  await details.getByRole('button', { name: 'أخذ المقاسات' }).click();
  await page.getByRole('option', { name: 'جاهز للاستلام' }).click();
  await pressIfShown(page.getByRole('button', { name: 'كمّل على أي حال' }));
  await pressIfShown(page.getByRole('dialog', { name: 'خصم القماش عند القص' }).getByRole('button', { name: 'خصم ونقل الطلب' }));
  const ready = page.getByRole('dialog', { name: 'الطلب جاهز' });
  await expect(ready).toBeVisible({ timeout: 20_000 });
  // No message is sent from a test.
  await ready.getByRole('button', { name: 'إغلاق' }).click();
  await expect.poll(async () => (await db().from('orders').select('status').eq('id', order.id).single()).data?.status, { message: 'the order is ready' }).toBe('ready');

  // Handed over: the rest, by card («شبكة»), in the same window.
  await details.getByRole('button', { name: 'جاهز للاستلام' }).click();
  await page.getByRole('option', { name: 'تم التسليم' }).click();
  const pay = page.getByRole('dialog', { name: 'استكمال الدفع' });
  await expect(pay.getByRole('textbox', { name: 'المبلغ المدفوع الآن' })).toHaveValue(String(rest));
  await pay.getByRole('button', { name: 'شبكة', exact: true }).click();
  await pay.getByRole('button', { name: 'تأكيد الدفع والاستلام' }).click();
  await expect(pay).toBeHidden({ timeout: 20_000 });

  // The invoice opens by itself, over the details, with focus on «طباعة» (seen-invoice-after-delivery-payment-task.md).
  const invoice = page.getByRole('dialog', { name: 'الفاتورة', exact: true });
  await expect(invoice, 'the invoice opens by itself after the delivery').toBeVisible({ timeout: 20_000 });
  const printed = invoice.locator('#print-area').first();
  await expect(printed, 'nothing is left').toContainText(/المتبقي \/ Remaining:\s*0\.00/);
  await expect(printed, 'and it names both ways').toContainText('نقدي + شبكة خارجية');
  await expect(invoice.getByRole('button', { name: 'طباعة', exact: true }), 'Enter prints').toBeFocused();
  await expect.poll(async () => (await db().from('orders').select('status').eq('id', order.id).single()).data?.status, { timeout: 20_000, message: 'the order is delivered' }).toBe('delivered');

  const { data: payments } = await db().from('payments').select('method, amount').eq('order_id', order.id).order('received_at', { ascending: true });
  expect((payments ?? []).map((p) => [p.method, Number(p.amount)]), 'two payments: 50 cash, the rest by card').toEqual([['cash', DEPOSIT], ['network', rest]]);
  expect(await cashTaken(shiftId), 'the drawer took the 50 only').toBeCloseTo(cashBefore + DEPOSIT, 2);

  // The invoice says both ways (م1), by name and with no amounts (the founder, 15 December: seen-split-payment-task.md). Delivered, the order is on «المنتهية» (on «الجارية» the first «استعراض الفاتورة»
  // was another order's: golden run 2); its own row's button.
  // Esc closes the invoice alone, then the details.
  await page.keyboard.press('Escape');
  await expect(invoice).toBeHidden();
  await expect(details).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(details).toBeHidden();
  await page.locator('#tour-orders-tabs').getByRole('button', { name: 'المنتهية' }).click();
  await page.getByPlaceholder('ابحث برقم الطلب أو اسم العميل...').fill(String(order.order_number));
  const row = page.locator('.group', { has: page.getByText(`#${order.order_number}`, { exact: true }) }).first();
  await row.getByTitle('استعراض الفاتورة').click();
  await expect(page.locator('#print-area').first(), 'the invoice names both ways').toContainText('نقدي + شبكة خارجية', { timeout: 20_000 });
});
