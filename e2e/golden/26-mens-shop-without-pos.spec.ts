import { expect, test, type Page } from '@playwright/test';
import { db } from './db';
import { NOPOS } from './fixtures';
import { chooseOrderCustomer, signInAs } from './helpers';

// Golden path 26 (seen-remove-pos-mens-tailoring-task.md, phase 6): a men's
// tailoring shop without the selling screen. Its people take the deposit, open
// and close the shift, hand the order over and take the rest, all from the
// order and from «الصندوق والفواتير»; what the shop sold from the selling
// screen before the lock is still there and can still be returned; and its
// owner can turn the selling screen back on. Checked in the database.
//
// The shop starts as every men's shop was before the lock (the selling screen
// on). It sells once, then it is locked as the lock writes it (20270218000001:
// the shop's modules written out, without `pos`).

test.describe.configure({ mode: 'serial' });

const WITHOUT_POS = ['orders', 'inventory', 'invoicing', 'customers'];
const sb = () => db();

const modules = async (): Promise<string[]> => {
  const { data } = await sb().from('tenants').select('enabled_modules').eq('id', NOPOS.tenantId).single();
  return (data?.enabled_modules as string[]) ?? [];
};
const openShiftOf = async (staffId: string): Promise<string | null> => {
  const { data } = await sb().from('shifts').select('id').eq('tenant_id', NOPOS.tenantId).eq('staff_id', staffId).eq('status', 'open');
  return data?.[0]?.id ?? null;
};
/**
 * The cash taken into a shift: its cash payments, read from the table. Not through
 * get_shift_cash_balance: that function answers the shop's own people only, and gives this
 * test's service account no row at all. What the function says is read off the screen instead
 * (the shift indicator, and the closing window's expected cash).
 */
const cashTaken = async (shiftId: string): Promise<number> => {
  const { data, error } = await sb().from('payments').select('amount').eq('tenant_id', NOPOS.tenantId).eq('shift_id', shiftId).eq('method', 'cash');
  if (error) throw new Error(`payments: ${JSON.stringify(error)}`);
  return (data ?? []).reduce((sum, p) => sum + Number(p.amount), 0);
};
const productStock = async (): Promise<number> => {
  const { data } = await sb().from('branch_inventory').select('quantity').eq('tenant_id', NOPOS.tenantId).eq('item_id', NOPOS.product.id).is('variant_id', null);
  return Number(data?.[0]?.quantity ?? 0);
};
const posSales = async () => {
  const { data } = await sb().from('orders').select('id, total_amount').eq('tenant_id', NOPOS.tenantId).eq('kind', 'pos_sale');
  return { count: data?.length ?? 0, total: (data ?? []).reduce((sum, o) => sum + Number(o.total_amount), 0) };
};
const theOrder = async () => {
  const { data } = await sb().from('orders').select('id, order_number, total_amount, paid_amount, remaining_amount, status, kind')
    .eq('tenant_id', NOPOS.tenantId).eq('kind', 'tailoring').order('created_at', { ascending: false }).limit(1);
  return data?.[0] ?? null;
};
const nav = (page: Page) => page.getByRole('navigation').first();

test('before the lock: the owner sells a ready-made item from the selling screen', async ({ page }) => {
  expect(await modules(), 'the shop starts with the selling screen').toContain('pos');
  await signInAs(page, NOPOS.owner.email);
  await page.goto('/sales');
  const openShift = page.getByRole('button', { name: 'تأكيد وفتح الوردية' });
  await page.getByRole('button', { name: 'نقطة البيع (POS)' }).first().click();
  await openShift.waitFor({ timeout: 8_000 }).catch(() => page.getByRole('button', { name: 'بيع جديد' }).click());
  await openShift.click();
  const search = page.getByPlaceholder('ابحث عن منتج أو باركود...');
  await expect(search).toBeVisible();
  await search.fill(NOPOS.product.name);
  await page.getByText(NOPOS.product.name).first().click();
  await page.keyboard.press('F8');
  await page.keyboard.press('Control+1');
  await page.keyboard.press('F9');

  await expect.poll(async () => (await posSales()).count, { message: 'the sale is saved' }).toBe(1);
  expect((await posSales()).total).toBeCloseTo(NOPOS.product.price * 1.15, 2);
  await expect.poll(productStock, { message: 'one item left stock' }).toBe(NOPOS.product.stock - 1);
});

test('the lock, then the cashier: a new order with its deposit, the shift opened from the order, the receipt', async ({ page }) => {
  test.setTimeout(150_000);
  // The lock, as 20270218000001 writes it for a men's shop: its modules written out, without the selling screen.
  const { error: lockError } = await sb().from('tenants').update({ enabled_modules: WITHOUT_POS }).eq('id', NOPOS.tenantId);
  expect(lockError, 'the shop is locked').toBeNull();
  expect(await modules()).toEqual(WITHOUT_POS);
  expect(await openShiftOf(NOPOS.cashier.staffId), 'the cashier has no shift yet').toBeNull();

  await signInAs(page, NOPOS.cashier.email);
  await page.goto('/');
  // «الوصول السريع», without «بيع سريع»; the section is «الصندوق والفواتير», not «المبيعات».
  await expect(page).toHaveURL(/\/start$/, { timeout: 20_000 });
  const tools = page.locator('[data-testid="quick-start"] [data-tool]');
  await expect(tools.first()).toBeVisible({ timeout: 20_000 });
  expect(await tools.evaluateAll((els) => els.map((e) => e.getAttribute('data-tool')))).toEqual(['new_order', 'deliver_order', 'today_orders', 'new_customer']);
  await expect(nav(page).getByRole('link', { name: 'الصندوق والفواتير' })).toBeVisible();
  await expect(nav(page).getByRole('link', { name: 'المبيعات' })).toHaveCount(0);
  await expect(page.locator('[data-shift-indicator="none"]'), 'the screen says there is no shift').toHaveCount(1);

  // «طلب جديد»: the customer, the date, the cloth, the price, and a deposit.
  await page.locator('[data-tool="new_order"]').click();
  const form = await chooseOrderCustomer(page, NOPOS.customer.name);
  await expect(form.getByRole('group', { name: 'العميل' })).toContainText(NOPOS.customer.name, { timeout: 20_000 });
  await form.getByRole('button', { name: /اختر التاريخ/ }).click();
  await page.getByRole('button', { name: 'اليوم' }).click();
  await form.getByRole('button', { name: 'اختر قماش...' }).click();
  await page.getByRole('option', { name: new RegExp(NOPOS.fabric.name) }).first().click();
  await form.getByRole('textbox', { name: 'سعر القطعة' }).fill('250');
  await form.getByRole('textbox', { name: 'المدفوع الآن' }).fill('100');
  // Money with no open shift: the order says so, under the paid amount.
  await expect(form.locator('[data-shift-notice]')).toContainText('ما فيه وردية مفتوحة');

  // Saving asks for the shift first, here, with no trip to a selling screen.
  await form.getByRole('button', { name: 'تأكيد وإنشاء الطلب' }).click();
  const openShift = page.getByRole('button', { name: 'تأكيد وفتح الوردية' });
  await expect(openShift).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('button', { name: 'احفظ بدون العربون' })).toBeVisible();
  await openShift.click();

  // Saved: the shop is registered for VAT, so the deposit issued the order's tax invoice, and it shows
  // after the order in place of the receipt (seen-order-invoice-partial-payment-task.md, Q1 and phase 3).
  const saved = page.getByRole('region', { name: 'حُفظ الطلب' });
  await expect(saved.locator('[data-order-saved-invoice]')).toBeVisible({ timeout: 30_000 });
  await expect(saved.getByRole('button', { name: 'طباعة الإيصال' })).toHaveCount(0);
  // Phase 3-B: on a computer the invoice is on the left, as paper, and the order with its buttons on the right, with
  // no scroll of the page; the invoice's own bar is not there, its buttons are the card's. On a phone the card comes first.
  await expect(saved.getByRole('button', { name: 'طباعة الفاتورة' })).toBeVisible();
  await expect(saved.locator('[data-saved-document] #print-area')).toBeVisible({ timeout: 20_000 });
  await expect(saved.getByRole('button', { name: 'طباعة', exact: true })).toHaveCount(0);
  const sides = async () => {
    const card = (await saved.locator('[data-saved-card]').boundingBox())!;
    const doc = (await saved.locator('[data-saved-document]').boundingBox())!;
    const scroll = await page.evaluate(() => document.scrollingElement!.scrollHeight - document.scrollingElement!.clientHeight);
    return { card, doc, scroll };
  };
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: 1400, height: 900 });
  await expect.poll(async () => { const s = await sides(); return s.doc.x + s.doc.width <= s.card.x + 1; }, { message: 'the invoice is left of the card' }).toBe(true);
  expect((await sides()).scroll, 'the page itself does not scroll').toBeLessThanOrEqual(1);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(async () => { const s = await sides(); return s.doc.y >= s.card.y + s.card.height - 1; }, { message: 'on a phone the invoice is under the card' }).toBe(true);
  await page.setViewportSize(size);

  const shiftId = await openShiftOf(NOPOS.cashier.staffId);
  expect(shiftId, 'the cashier\'s shift is open in the database').toBeTruthy();
  const order = await theOrder();
  expect(order, 'the order is saved').toBeTruthy();
  expect(Number(order!.paid_amount), 'the deposit is on the order').toBeCloseTo(100, 2);
  expect(Number(order!.remaining_amount)).toBeCloseTo(Number(order!.total_amount) - 100, 2);
  await expect.poll(() => cashTaken(shiftId!), { message: 'the deposit is in the shift of the cashier, as cash' }).toBeCloseTo(100, 2);
  const { data: depositInvoice } = await sb().from('tax_invoices').select('total_amount, paid_amount').eq('tenant_id', NOPOS.tenantId).eq('order_id', order!.id);
  expect(depositInvoice, 'one tax invoice for the order, from its deposit').toHaveLength(1);
  expect(Number(depositInvoice![0].total_amount), 'for the order\'s whole value').toBeCloseTo(Number(order!.total_amount), 2);
  expect(Number(depositInvoice![0].paid_amount), 'showing the 100 paid').toBeCloseTo(100, 2);

  await saved.getByRole('button', { name: 'تم', exact: true }).click();
  await expect(page).toHaveURL(/\/start$/, { timeout: 20_000 });
  // «الوردية مفتوحة · الرصيد»: the deposit is what the drawer holds.
  await expect(page.locator('[data-shift-indicator="open"]'), 'the screen says the shift is open, with its balance').toContainText('100', { timeout: 20_000 });
});

test('the cashier hands the order over and takes the rest', async ({ page }) => {
  test.setTimeout(150_000);
  const order = await theOrder();
  test.skip(!order, 'no order (the path before did not run)');
  const shiftId = await openShiftOf(NOPOS.cashier.staffId);
  const rest = Number(order!.remaining_amount);
  expect(rest, 'something is still owed').toBeGreaterThan(0);

  await signInAs(page, NOPOS.cashier.email);
  await page.goto('/orders');
  await page.getByPlaceholder('ابحث برقم الطلب أو اسم العميل...').fill(String(order!.order_number));
  await page.getByRole('button', { name: 'التفاصيل' }).first().click();
  const details = page.getByRole('dialog', { name: 'تفاصيل الطلب' });
  await details.getByRole('button', { name: 'أخذ المقاسات' }).click();
  await page.getByRole('option', { name: 'تم التسليم' }).click();
  // Money is owed: handing over takes it first, in the same window.
  const pay = page.getByRole('dialog', { name: 'استكمال الدفع' });
  await expect(pay.getByRole('textbox', { name: 'المبلغ المدفوع الآن' })).toHaveValue(String(rest));
  await pay.getByRole('button', { name: 'تأكيد الدفع والاستلام' }).click();
  await expect(pay).toBeHidden({ timeout: 20_000 });

  // The screen follows without a reload (trial on staging, 2026-12-08: the
  // details window kept «المتبقي 150، أخذ المقاسات» and the head «· 100.00»).
  await expect(details.getByText('تم تسليم الطلب وإغلاقه بنجاح'), 'the open details window shows the order as handed over').toBeVisible({ timeout: 20_000 });
  await expect(details.getByRole('button', { name: 'تسديد المتبقي' }), 'and no longer asks for the rest').toHaveCount(0);
  await expect(page.locator('[data-shift-indicator="open"]'), 'the balance at the head of the orders has the rest too')
    .toContainText(Number(order!.total_amount).toFixed(2), { timeout: 20_000 });

  await expect.poll(async () => (await theOrder())?.status, { timeout: 20_000, message: 'the order is delivered' }).toBe('delivered');
  const after = await theOrder();
  expect(Number(after!.remaining_amount), 'nothing is owed').toBeCloseTo(0, 2);
  expect(Number(after!.paid_amount)).toBeCloseTo(Number(after!.total_amount), 2);
  await expect.poll(() => cashTaken(shiftId!), { message: 'the deposit and the rest are in the shift of the cashier' }).toBeCloseTo(Number(after!.total_amount), 2);
});

test('the sale made before the lock is still there, and the owner returns it', async ({ page }) => {
  expect(await posSales(), 'the old sale is untouched by the lock').toMatchObject({ count: 1 });
  expect((await posSales()).total).toBeCloseTo(NOPOS.product.price * 1.15, 2);
  const { data: invoices } = await sb().from('tax_invoices').select('invoice_number, order_id').eq('tenant_id', NOPOS.tenantId).order('created_at', { ascending: true }).limit(1);
  expect(invoices, 'its tax invoice is there').toHaveLength(1);
  const invoice = invoices![0];
  const before = await productStock();

  await signInAs(page, NOPOS.owner.email);
  await page.goto('/sales');
  // No selling tab; the returns are a tab of «الصندوق والفواتير».
  await expect(page.locator('#tour-pos-tabs')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('button', { name: 'نقطة البيع (POS)' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'بيع جديد' })).toHaveCount(0);
  await page.locator('#tour-pos-tabs').getByRole('button', { name: 'المرتجعات' }).click();
  await page.getByPlaceholder('أدخل رقم الفاتورة أو رقم جوال العميل للبحث...').fill(String(invoice.invoice_number));
  await page.getByRole('button', { name: 'بحث' }).click();
  await page.getByPlaceholder('اكتب سبب الإرجاع هنا...').fill('مقاس غير مناسب');
  await page.getByRole('button', { name: 'تأكيد الإرجاع' }).first().click();
  const confirm = page.getByRole('dialog', { name: 'تأكيد عملية الإرجاع' });
  await confirm.getByRole('button').last().click();

  await expect.poll(async () => {
    const { data } = await sb().from('sales_returns').select('id').eq('tenant_id', NOPOS.tenantId).eq('order_id', invoice.order_id);
    return data?.length ?? 0;
  }, { timeout: 20_000, message: 'the return is recorded' }).toBe(1);
  await expect.poll(productStock, { message: 'the item is back in stock' }).toBe(before + 1);
  expect(await posSales(), 'the sale itself is not deleted').toMatchObject({ count: 1 });
});

test('the cashier closes the shift from «الصندوق والفواتير»: counted matches expected', async ({ page }) => {
  const shiftId = await openShiftOf(NOPOS.cashier.staffId);
  test.skip(!shiftId, 'no open shift (the paths before did not run)');
  const order = await theOrder();
  // What the cashier counts in the drawer: the deposit and the rest of the one order, nothing else.
  const expected = Number(order!.total_amount);
  expect(await cashTaken(shiftId!), 'the shift took the deposit and the rest, nothing else').toBeCloseTo(expected, 2);

  await signInAs(page, NOPOS.cashier.email);
  await page.goto('/sales');
  await expect(page.locator('#tour-pos-tabs')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('button', { name: 'نقطة البيع (POS)' })).toHaveCount(0);
  await page.getByRole('button', { name: 'إغلاق الوردية' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'إغلاق الوردية' });
  // The window says what the server expects (get_shift_cash_balance, as the cashier).
  await expect(dialog, 'the expected cash is the deposit and the rest').toContainText(expected.toFixed(2), { timeout: 20_000 });
  await dialog.getByRole('textbox', { name: 'صافي الكاش الفعلي بالدرج' }).fill(String(expected));
  await dialog.getByRole('button', { name: 'تأكيد وإغلاق الوردية' }).click();

  await expect.poll(async () => {
    const { data } = await sb().from('shifts').select('status').eq('id', shiftId!).single();
    return data?.status;
  }, { timeout: 20_000, message: 'the shift is closed' }).toBe('closed');
  const { data: closed } = await sb().from('shifts').select('*').eq('id', shiftId!).single();
  const z = closed as { actual_cash?: number; expected_cash?: number } | null;
  expect(Number(z?.expected_cash), 'the Z report expects the deposit and the rest').toBeCloseTo(expected, 2);
  expect(Math.abs(Number(z?.actual_cash) - Number(z?.expected_cash)), `counted matches expected: ${JSON.stringify({ actual: z?.actual_cash, expected: z?.expected_cash })}`).toBeLessThan(0.01);
});

test('the owner turns the selling screen back on in the settings, and off again', async ({ page }) => {
  test.setTimeout(150_000);
  const logged = async () => {
    const { data } = await sb().from('employee_activity_logs').select('id, staff_id').eq('tenant_id', NOPOS.tenantId).eq('action', 'pos_module_change');
    return data ?? [];
  };
  expect(await modules()).toEqual(WITHOUT_POS);

  await signInAs(page, NOPOS.owner.email);
  await page.goto('/settings');
  const option = page.locator('[data-pos-module]');
  await expect(option).toHaveAttribute('data-pos-module', 'off', { timeout: 20_000 });
  await expect(option.getByRole('heading', { name: 'بيع المنتجات الجاهزة (نقطة البيع)' })).toBeVisible();
  await option.getByRole('button', { name: 'تفعيل نقطة البيع' }).click();
  await expect(option).toHaveAttribute('data-pos-module', 'on', { timeout: 20_000 });

  // The database, and its line in the shop's operations log under the owner.
  await expect.poll(modules, { message: 'the shop has the selling screen' }).toEqual(['pos', ...WITHOUT_POS]);
  expect((await logged()).map((l) => l.staff_id)).toEqual([NOPOS.owner.staffId]);
  // The section has its name back, and the whole selling screen.
  await expect(nav(page).getByRole('link', { name: 'المبيعات' })).toBeVisible();
  await expect(nav(page).getByRole('link', { name: 'الصندوق والفواتير' })).toHaveCount(0);
  await page.goto('/sales');
  await page.getByRole('button', { name: 'نقطة البيع (POS)' }).first().click();
  await expect(page.getByRole('button', { name: 'بيع جديد' })).toBeVisible({ timeout: 20_000 });

  // Off again: asked first, nothing deleted.
  await page.goto('/settings');
  await expect(option).toHaveAttribute('data-pos-module', 'on', { timeout: 20_000 });
  await option.getByRole('button', { name: 'إيقاف نقطة البيع' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'إيقاف نقطة البيع' }).click();
  await expect(option).toHaveAttribute('data-pos-module', 'off', { timeout: 20_000 });
  await expect.poll(modules, { message: 'the selling screen is off, the rest stays' }).toEqual(WITHOUT_POS);
  expect(await logged()).toHaveLength(2);
  await expect(nav(page).getByRole('link', { name: 'الصندوق والفواتير' })).toBeVisible();
  expect(await posSales(), 'the old sale is still there').toMatchObject({ count: 1 });
});
