import { expect, test } from '@playwright/test';
import { db } from './db';
import { CUSTOMER, FABRIC, SHOP, STAFF } from './fixtures';
import { chooseOrderCustomer, orderTab, signIn } from './helpers';

// Golden path 35 (seen-order-invoice-note-task.md): a note on the invoice, written with the order.
// «ملاحظات» holds two fields: the operator's notes (never printed for the customer) and the note on the
// invoice. An order with both and a deposit: the invoice that opens on the save has «ملاحظة / Note:» and
// the note, after the payment, and not the operator's words; the database keeps the note with the invoice;
// and «تعديل الطلب» shows it read only, since the invoice is issued.

test.use({ viewport: { width: 1366, height: 768 } });

const NOTE = 'الاستلام بعد العيد، والقماش من العميل.';
const OPERATOR = 'الكبك مزدوج للاختبار';

const openShift = async (): Promise<string | null> => {
  const { data } = await db().from('shifts').select('id').eq('tenant_id', SHOP.tenantId).eq('staff_id', STAFF.owner.staffId).eq('status', 'open');
  return data?.[0]?.id ?? null;
};

test('an order with a note on its invoice: the invoice prints it, the operator\'s notes stay off it, and it is locked after', async ({ page }) => {
  test.setTimeout(150_000);
  const startedAt = new Date().toISOString();
  await signIn(page, 'owner');

  // A deposit is taken on a shift.
  if (!(await openShift())) {
    await page.goto('/sales');
    const confirm = page.getByRole('button', { name: 'تأكيد وفتح الوردية' });
    await page.getByRole('button', { name: 'نقطة البيع (POS)' }).first().click();
    await confirm.waitFor({ timeout: 8_000 }).catch(() => page.getByRole('button', { name: 'بيع جديد' }).click());
    await confirm.click();
    await expect.poll(openShift, { message: 'the shift is open' }).toBeTruthy();
  }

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

  // «ملاحظات»: the two fields, each saying who sees it; the counter follows the note on the invoice.
  await form.locator('[data-order-extra="notes"]').first().click();
  const notes = page.getByRole('dialog', { name: 'الملاحظات' });
  await expect(notes.getByText('ما تطلع للعميل', { exact: true })).toBeVisible();
  await expect(notes.getByText('تطلع للعميل في الفاتورة', { exact: true })).toBeVisible();
  await notes.getByRole('textbox', { name: 'ملاحظات للمشغل' }).fill(OPERATOR);
  await notes.getByRole('textbox', { name: 'ملاحظة على الفاتورة' }).fill(NOTE);
  await expect(notes.locator('[data-invoice-note-count]')).toHaveText(`${NOTE.length} / 200`);
  await notes.getByRole('button', { name: 'تم', exact: true }).click();
  await expect(notes).toBeHidden();

  await orderTab(form, 'pay');
  await form.getByRole('textbox', { name: 'المدفوع الآن' }).fill('50');
  await form.locator('[data-paid-with]').getByRole('button', { name: 'نقدي', exact: true }).click();
  await form.getByRole('button', { name: 'حفظ الطلب' }).click();

  // The deposit issues the invoice; it opens on the save with the note after the payment, and not the operator's notes.
  const saved = page.getByRole('region', { name: 'حُفظ الطلب' });
  await expect(saved).toBeVisible({ timeout: 20_000 });
  const note = saved.locator('#print-area [data-testid="invoice-order-note"]');
  await expect(note, 'the invoice has the note').toContainText('ملاحظة / Note:', { timeout: 20_000 });
  await expect(note).toContainText(NOTE);
  await expect(saved.locator('#print-area'), 'the operator\'s notes are not on the invoice').not.toContainText(OPERATOR);
  const after = await saved.locator('#print-area').evaluate((area) => {
    const pay = area.querySelector('[data-pay-ar]'); const n = area.querySelector('[data-testid="invoice-order-note"]');
    return !!(pay && n && pay.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING);
  });
  expect(after, 'the note comes after the payment').toBe(true);
  await saved.getByRole('button', { name: 'تم', exact: true }).click();

  // The database: the order's note, and the invoice's own copy of it.
  const { data: orders } = await db().from('orders').select('id, order_number, invoice_note, notes')
    .eq('tenant_id', SHOP.tenantId).eq('customer_id', CUSTOMER.id).eq('kind', 'tailoring').gte('created_at', startedAt)
    .order('created_at', { ascending: false }).limit(1);
  expect(orders, 'the order is saved').toHaveLength(1);
  const order = orders![0];
  expect(order.invoice_note).toBe(NOTE);
  const { data: invoice } = await db().from('tax_invoices').select('notes').eq('order_id', order.id).single();
  const meta = JSON.parse(String(invoice!.notes).replace(/^__INVOICE_EXT_METADATA__:/, ''));
  expect(meta.invoice_note, 'the invoice keeps the note').toBe(NOTE);
  expect(String(invoice!.notes), 'and not the operator\'s notes').not.toContain(OPERATOR);

  // «تعديل الطلب»: the invoice is issued, so its note is read only, and says why.
  await page.getByPlaceholder('ابحث برقم الطلب أو اسم العميل...').fill(String(order.order_number));
  await page.getByRole('button', { name: 'التفاصيل' }).first().click();
  const details = page.getByRole('dialog', { name: 'تفاصيل الطلب' });
  await expect(details.locator('[data-order-invoice-note]'), 'the details show the note').toContainText(NOTE);
  await details.getByRole('button', { name: 'تعديل الطلب' }).click();
  const edit = page.getByRole('dialog', { name: /تعديل الطلب/ });
  const field = edit.getByRole('textbox', { name: 'ملاحظة على الفاتورة' });
  await expect(field).toHaveValue(NOTE, { timeout: 20_000 });
  await expect(field).toHaveAttribute('readonly', '');
  await expect(edit.getByText('الفاتورة صدرت، الملاحظة ما تتغير')).toBeVisible();
});
