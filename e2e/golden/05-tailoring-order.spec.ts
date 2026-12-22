import { expect, test } from '@playwright/test';
import { db } from './db';
import { CUSTOMER, FABRIC, SHOP } from './fixtures';
import { chooseOrderCustomer, openNewOrder, openOrderDetails, signIn, orderTab } from './helpers';

// Golden path 5 (seen-merchant-trial-test-2026-11-26.md, phase 2 items 2, 3
// and 6): a tailoring order for a returning customer comes filled with their
// preferences; at cutting the thobe's buttons leave stock with the cloth,
// once; moving it to "ready" offers to tell the customer. Checked in the database.

test.use({ viewport: { width: 820, height: 1180 } });

const BUTTONS = { id: '0e000000-0000-4000-8000-0000000000f5', name: 'أزرار الاختبار', stock: 200 };

test.beforeAll(async () => {
  const sb = db();
  // The customer's saved preferences: hard padding, Saudi cutting, a visible pocket.
  await sb.from('customers').update({
    measurements: { length: 145, chest: 104, sleeve: 62, collarPadding: 'hard', cuttingType: 'saudi', pocketType: 'visible' },
  }).eq('id', CUSTOMER.id);
  // Buttons in stock, and "a thobe takes 5 buttons" kept once by the shop.
  await sb.from('inventory_items').upsert({ id: BUTTONS.id, tenant_id: SHOP.tenantId, name: BUTTONS.name, sku: 'GOLDEN-BUTTONS', category: 'accessories', unit: 'piece', base_unit: 'piece', conversion_rate: 1, price_per_unit: 1, min_threshold: 0 });
  // Exactly 200 buttons in the main branch (no upsert: the table has no such unique key).
  await sb.from('branch_inventory').delete().eq('tenant_id', SHOP.tenantId).eq('item_id', BUTTONS.id);
  const { error: stockError } = await sb.from('branch_inventory').insert({ tenant_id: SHOP.tenantId, branch_id: SHOP.branchId, item_id: BUTTONS.id, quantity: BUTTONS.stock });
  if (stockError) throw new Error(`stock seed: ${stockError.message}`);
  const { error } = await sb.from('garment_components').upsert({ tenant_id: SHOP.tenantId, garment_type: 'ثوب', item_id: BUTTONS.id, quantity: 5 }, { onConflict: 'tenant_id,garment_type,item_id' });
  if (error) throw new Error(`components seed: ${error.message}`);
});

const buttonsStock = async () => {
  const { data } = await db().from('branch_inventory').select('quantity').eq('tenant_id', SHOP.tenantId).eq('item_id', BUTTONS.id).is('variant_id', null);
  return Number(data?.[0]?.quantity ?? 0);
};

test("a returning customer's order, its buttons at cutting, and the 'ready' message", async ({ page }) => {
  test.setTimeout(150_000);
  const startedAt = new Date().toISOString();
  await signIn(page, 'owner');
  await page.goto('/orders');
  await openNewOrder(page);
  // The customer first (seen-order-flow-customer-first-task.md); their preferences fill the piece, and the order says so.
  const form = await chooseOrderCustomer(page, CUSTOMER.name);
  await expect(form.getByRole('group', { name: 'العميل' })).toContainText(CUSTOMER.name);
  await expect(form.getByText(`تم تعبئة تفضيلات ${CUSTOMER.name}`)).toBeVisible();
  // The preferences are on the order's own page (seen-order-measure-inline-task.md): on the thobe, the whole list one
  // press away in a window. This path is an iPad upright: they are a tab, and the page with them is the order still.
  await orderTab(form, 'prefs');
  await expect(page.getByRole('button', { name: 'موافق' }), 'no page of the piece, no second button to save').toHaveCount(0);
  await form.getByRole('button', { name: 'عرض كل الخيارات' }).first().click();
  const allOptions = page.getByRole('dialog', { name: 'تفضيلات هذي القطعة' });
  await expect(allOptions.locator('button[aria-pressed="true"]').filter({ hasText: 'قاسي' }).first()).toBeVisible();
  await expect(allOptions.locator('button[aria-pressed="true"]').filter({ hasText: 'سعودي' }).first()).toBeVisible();
  await allOptions.getByRole('button', { name: 'تم', exact: true }).click();

  await orderTab(form, 'pay');
  await form.getByRole('button', { name: /اختر التاريخ/ }).click();
  await page.getByRole('button', { name: 'اليوم' }).click();
  await orderTab(form, 'pieces');
  await form.getByRole('button', { name: 'اختر قماش...' }).click();
  await page.getByRole('option', { name: new RegExp(FABRIC.name) }).first().click();
  await form.getByRole('textbox', { name: 'سعر القطعة' }).fill('250');
  await form.getByRole('button', { name: 'حفظ الطلب' }).click();
  await expect(form).toBeHidden({ timeout: 20_000 });
  // seen-remove-pos-mens-tailoring-task.md, phase 3: the summary with «طباعة الإيصال» now shows after any order;
  // «تم» goes back to the list. The one step this path gained.
  const savedPage = page.getByRole('region', { name: 'حُفظ الطلب' });
  await expect(savedPage.getByRole('button', { name: 'طباعة الإيصال' })).toBeVisible();
  await savedPage.getByRole('button', { name: 'تم', exact: true }).click();

  const { data: orders } = await db().from('orders').select('id, order_number, kind, components_taken_at')
    .eq('tenant_id', SHOP.tenantId).eq('customer_id', CUSTOMER.id).eq('kind', 'tailoring').gte('created_at', startedAt).order('created_at', { ascending: false }).limit(1);
  expect(orders, 'the tailoring order is saved').toHaveLength(1);
  const order = orders![0];
  const { data: lines } = await db().from('order_items').select('collar_padding, cutting_type, pocket_type').eq('order_id', order.id);
  expect(lines?.[0], `the line carries the customer's preferences: ${JSON.stringify(lines)}`).toMatchObject({ collar_padding: 'hard', cutting_type: 'saudi', pocket_type: 'visible' });

  // Cutting: the 5 buttons with the cloth, in the same move.
  const before = await buttonsStock();
  expect(before, 'the buttons are in stock before cutting').toBe(BUTTONS.stock);
  await openOrderDetails(page, order.order_number, CUSTOMER.name);
  const details = page.getByRole('dialog', { name: 'تفاصيل الطلب' });
  await details.getByRole('button', { name: 'أخذ المقاسات' }).click();
  await page.getByRole('option', { name: 'قص القماش' }).click();
  // M7 (seen-full-live-audit-2026-12-02-task.md): measurements missing are
  // named before cutting, and the person may go on.
  await expect(page.getByText('المقاسات ناقصة')).toBeVisible();
  await page.getByRole('button', { name: 'كمّل على أي حال' }).click();
  const cutting = page.getByRole('dialog', { name: 'خصم القماش عند القص' });
  await expect(cutting.getByRole('textbox', { name: `كمية ${BUTTONS.name}` })).toHaveValue('5');
  await cutting.getByRole('button', { name: 'خصم ونقل الطلب' }).click();
  await expect(cutting).toBeHidden({ timeout: 20_000 });

  await expect.poll(buttonsStock, { message: '5 buttons left stock at cutting' }).toBe(before - 5);
  const { data: cut } = await db().from('orders').select('components_taken_at').eq('id', order.id).single();
  expect(cut?.components_taken_at, 'the order remembers its components were taken').toBeTruthy();

  // On to "ready": nothing moves twice, and the WhatsApp suggestion appears.
  await details.getByRole('button', { name: 'قص القماش' }).click();
  await page.getByRole('option', { name: 'جاهز للاستلام' }).click();
  await expect(page.getByRole('dialog', { name: 'الطلب جاهز' })).toBeVisible({ timeout: 20_000 });
  expect(await buttonsStock(), 'the buttons are taken once only').toBe(before - 5);
});

// seen-order-flow-customer-first-task.md: a new customer from the short window
// of the pick page (the name and the mobile), a new tailor from the tailors'
// list («إضافة خياط» is its first row), and two pieces, each with its own
// preferences. Everything made here is removed afterwards, so the
// screens that follow (zz-screens) still match the shop as seeded.
const NEW_CUSTOMER = { name: 'عميل من القائمة', phone: '0502223344' };
const NEW_TAILOR = { name: 'خياط من القائمة', email: 'list-tailor@golden.test', phone: '0503334455' };
let listPathStartedAt = '';

test.afterAll(async () => {
  const sb = db();
  if (!listPathStartedAt) return;
  const { data: customers } = await sb.from('customers').select('id').eq('tenant_id', SHOP.tenantId).eq('name', NEW_CUSTOMER.name);
  for (const c of customers ?? []) await sb.from('orders').delete().eq('customer_id', c.id);
  await sb.from('customers').delete().eq('tenant_id', SHOP.tenantId).eq('name', NEW_CUSTOMER.name);
  await sb.from('notifications').delete().eq('tenant_id', SHOP.tenantId).gte('created_at', listPathStartedAt);
  const { data: staff } = await sb.from('staff').select('id, uid').eq('tenant_id', SHOP.tenantId).eq('email', NEW_TAILOR.email);
  await sb.from('staff').delete().eq('tenant_id', SHOP.tenantId).eq('email', NEW_TAILOR.email);
  for (const s of staff ?? []) {
    if (!s.uid) continue;
    await sb.from('users').delete().eq('id', s.uid);
    await sb.auth.admin.deleteUser(s.uid);
  }
});

// A usual thobe length in the test shop's unit (inches): nothing to ask about.
const LENGTH = '57';
test('a new customer in the order\'s own box, a new tailor from the list, two pieces with their own preferences', async ({ page }) => {
  test.setTimeout(150_000);
  listPathStartedAt = new Date().toISOString();
  await signIn(page, 'owner');
  await page.goto('/orders');
  await openNewOrder(page);
  // The customer in the order's field: «أضف "…" كعميل جديد» first in its list. Chosen, the box itself takes the new
  // customer, the name typed already in it -- no window (seen-order-inline-customer-task.md, item 1). No measurements in it.
  await page.getByRole('combobox', { name: 'العميل' }).fill(NEW_CUSTOMER.name);
  await page.getByRole('option', { name: `أضف "${NEW_CUSTOMER.name}" كعميل جديد` }).click();
  const quick = page.getByRole('group', { name: 'عميل جديد' });
  await expect(page.getByRole('dialog'), 'no window').toHaveCount(0);
  await expect(quick.getByRole('textbox', { name: 'الاسم' })).toHaveValue(NEW_CUSTOMER.name);
  await expect(page.getByLabel('اسم المنشأة'), 'the organisation\'s fields only on «مؤسسة؟»').toHaveCount(0);
  await quick.getByRole('textbox', { name: 'رقم الجوال' }).fill(NEW_CUSTOMER.phone);
  await quick.getByRole('textbox', { name: 'رقم الجوال' }).press('Enter');
  await expect(quick).toBeHidden({ timeout: 20_000 });
  // Saved: straight on to the order, the customer on its card.
  const form = page.getByRole('region', { name: 'إنشاء طلب جديد' });
  await expect(form.getByRole('group', { name: 'العميل' }), 'the new customer is the order\'s').toContainText(NEW_CUSTOMER.name, { timeout: 20_000 });
  await orderTab(form, 'measures');
  // Item 4: the measurements open on «رسومي».
  await expect(form.locator('[data-measure-views]').getByRole('tab', { name: /^رسومي/ }), 'the measurements open on «رسومي»').toHaveAttribute('aria-selected', 'true');
  await expect(form.locator('[data-measure-fields] #mfit-length'), 'their measurements are here to type, none in yet').toHaveValue('');

  // The tailor: «إضافة خياط», the first row of its list (no link above it).
  await orderTab(form, 'pay');
  await expect(form.getByRole('button', { name: 'إضافة خياط' }), 'no link above the list').toHaveCount(0);
  await form.getByRole('button', { name: 'بلا تعيين' }).click();
  await expect(page.getByRole('option').first()).toHaveText(/إضافة خياط/);
  await page.getByRole('option', { name: 'إضافة خياط' }).click();
  const employee = page.getByRole('dialog', { name: 'إضافة موظف جديد' });
  await employee.getByLabel('الاسم الكامل').fill(NEW_TAILOR.name);
  await employee.getByPlaceholder('user@example.com').fill(NEW_TAILOR.email);
  await employee.getByPlaceholder('••••••••').last().fill('Golden-Path-Tailor-1');
  await employee.getByPlaceholder('+966500000000').fill(NEW_TAILOR.phone);
  await employee.getByRole('button', { name: 'اختر الفرع...' }).click();
  await page.getByRole('option', { name: 'الفرع الرئيسي' }).click();
  await employee.getByRole('button', { name: 'تأكيد الإضافة' }).click();
  await expect(employee).toBeHidden({ timeout: 30_000 });
  await expect(form.getByRole('button', { name: NEW_TAILOR.name }), 'the new tailor is chosen').toBeVisible({ timeout: 20_000 });

  await form.getByRole('button', { name: /اختر التاريخ/ }).click();
  await page.getByRole('button', { name: 'اليوم' }).click();
  await orderTab(form, 'pieces');
  await form.getByRole('button', { name: 'اختر قماش...' }).click();
  await page.getByRole('option', { name: new RegExp(FABRIC.name) }).first().click();
  await form.getByRole('textbox', { name: 'سعر القطعة' }).fill('220');

  // A second piece: the new one is the one shown, its card over the payment; the first is its button in the line.
  await form.getByRole('button', { name: 'تفصيل جديد' }).click();
  const piece = (index: number) => form.locator(`[data-order-piece="${index}"]`).filter({ visible: true });
  await expect(piece(1)).toHaveAttribute('aria-pressed', 'true');
  await form.getByRole('button', { name: 'اختر قماش...' }).click();
  await page.getByRole('option', { name: new RegExp(FABRIC.name) }).first().click();
  await form.getByRole('textbox', { name: 'سعر القطعة' }).fill('180');
  await piece(0).click();
  await expect(form.getByRole('textbox', { name: 'سعر القطعة' })).toHaveValue('220');
  // The length, typed on the order: the customer's, one set for the two pieces.
  await orderTab(form, 'measures');
  await form.locator('[data-measure-fields] #mfit-length').fill(LENGTH);
  // The first piece gets a collar: pressing the thobe's neck opens its window.
  await orderTab(form, 'prefs');
  await form.locator('[data-zone="neck"]').first().dispatchEvent('click');
  const neck = page.getByRole('dialog', { name: 'تفضيلات الرقبة' });
  await neck.getByRole('button', { name: 'قلاب', exact: true }).click();
  await neck.getByRole('button', { name: 'تم', exact: true }).click();
  await expect(form.locator('[data-prefs-count="1"]'), '«ثوب 1» has its collar').toBeVisible();
  // «ثوب 2» has its own preferences, none yet; the measurements are the same.
  await piece(1).click();
  await expect(form.locator('[data-prefs-count="0"]'), '«ثوب 2» has none').toBeVisible();
  await orderTab(form, 'measures');
  await expect(form.locator('[data-measure-fields] #mfit-length')).toHaveValue(LENGTH);

  // One press: the measurement on the customer, then the order.
  await form.getByRole('button', { name: 'حفظ الطلب' }).click();
  await expect(form).toBeHidden({ timeout: 20_000 });

  const { data: customer } = await db().from('customers').select('id, measurements').eq('tenant_id', SHOP.tenantId).eq('name', NEW_CUSTOMER.name).single();
  expect(Number((customer!.measurements as { length?: number } | null)?.length), 'the length is saved on the customer by the same press').toBeGreaterThan(0);
  const { data: tailor } = await db().from('staff').select('id, role').eq('tenant_id', SHOP.tenantId).eq('email', NEW_TAILOR.email).single();
  expect(tailor?.role, 'added as a tailor').toBe('tailor');
  const { data: orders } = await db().from('orders').select('id, customer_id, assigned_tailor_id').eq('tenant_id', SHOP.tenantId).gte('created_at', listPathStartedAt);
  expect(orders, 'one order').toHaveLength(1);
  expect(orders![0]).toMatchObject({ customer_id: customer!.id, assigned_tailor_id: tailor!.id });
  // Each piece keeps its own preferences: the collar is the first piece's only.
  const { data: pieces } = await db().from('order_items').select('price, collar_type').eq('order_id', orders![0].id);
  const collarOf = (price: number) => pieces?.find((l) => Number(l.price) === price)?.collar_type ?? null;
  expect(pieces, `two pieces: ${JSON.stringify(pieces)}`).toHaveLength(2);
  expect([collarOf(220), collarOf(180)]).toEqual(['classic', null]);
});
