import { expect, test, type Page } from '@playwright/test';
import { db } from './db';
import { TEST_PASSWORD } from './fixtures';
import { signInAs } from './helpers';
import { trialEmail } from './trialShop';
import { findWord } from './verticals/flow';

// Golden path 46 (seen-ready-made-vertical-task.md, phase 4): «ملابس جاهزة». A new ready-made shop signs up from
// the sign-up screen -> «الوصول السريع» (sell, add a product, the stock, the shift; no order) -> a product in three
// sizes and two colours, its stock received as the opening balance shared on the six -> «مبروك» for the first
// product -> a shift -> a sale of two pieces paid by cash and card -> its tax invoice -> the sale returned, the
// pieces back on their own size and colour -> the shift closed. Then the same shop on a 390 phone. On every screen
// on the way: nothing of made-to-measure work. Shots in golden-screens/ready-made (artifact golden-screens).
//
// The activity started «قريباً» (20270317000000) and opened once this path was green (20270317000002).

test.use({ actionTimeout: 20_000 });
test.describe.configure({ mode: 'serial' });

const SHOTS = 'golden-screens/ready-made';
const WORKSHOP_WORDS = ['خياط', 'تفصيل', 'ياردة', 'مقاسات الجسم'];
const PRODUCT = 'عباية الاختبار الجاهزة';
const SIZES = ['S', 'M', 'L'];
const COLOURS = ['أسود', 'كحلي'];
const party = (page: Page) => page.locator('[data-celebration]');
const unique = () => `${Date.now()}${Math.floor(Math.random() * 1000)}`;
const email = trialEmail('ready-made');
let tenantId = '';

async function workshopWords(where: string, page: Page): Promise<string[]> {
  const text = await page.locator('body').innerText();
  return WORKSHOP_WORDS.flatMap((word) => {
    const at = findWord(text, word);
    return at < 0 ? [] : [`${where}: «${word}» in «${text.slice(Math.max(0, at - 25), at + word.length + 25).replace(/\s+/g, ' ')}»`];
  });
}

/** Each variant's stock in the main branch, by its name («M - أسود»). */
async function variantStock(): Promise<Record<string, number>> {
  const { data: item } = await db().from('inventory_items').select('id').eq('tenant_id', tenantId).eq('name', PRODUCT).single();
  const { data: variants } = await db().from('inventory_variants').select('id, name').eq('item_id', item!.id);
  const { data: rows } = await db().from('branch_inventory').select('variant_id, quantity').eq('item_id', item!.id).not('variant_id', 'is', null);
  const nameOf = new Map((variants || []).map((v) => [v.id, v.name as string]));
  return Object.fromEntries((rows || []).map((r) => [nameOf.get(r.variant_id) ?? r.variant_id, Number(r.quantity)]));
}

/** The POS with a shift open, as the other activities' path does it (verticals/flow.ts): the shift's window comes by
 * itself or with «بيع جديد», and is confirmed either way. */
async function openPosShift(page: Page) {
  const openShift = page.getByRole('button', { name: 'تأكيد وفتح الوردية' });
  await page.getByRole('button', { name: 'نقطة البيع (POS)' }).first().click();
  await openShift.waitFor({ timeout: 8_000 }).catch(() => page.getByRole('button', { name: 'بيع جديد' }).click());
  await openShift.click();
  await expect(openShift).toBeHidden({ timeout: 15_000 });
  // No window left over the POS once the shift is open; if one stays, the failure says what it says.
  const left = page.locator('#headlessui-portal-root [role="dialog"]');
  await expect.poll(async () => ((await left.count()) ? (await left.first().innerText()).replace(/\s+/g, ' ').slice(0, 200) : ''),
    { timeout: 20_000, message: 'no window left over the POS once the shift is open' }).toBe('');
}

const noSideScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('a ready-made shop signs up, adds a product in sizes and colours, sells it, takes it back and closes the shift', async ({ browser }) => {
  test.setTimeout(420_000);
  const page = await (await browser.newContext({ viewport: { width: 1366, height: 768 } })).newPage();
  const found: string[] = [];

  // 1. The sign-up screen: «ملابس جاهزة», third, chosen by its pill.
  await page.addInitScript(() => { try { localStorage.setItem('hasSeenOnboarding', 'true'); } catch { /* none */ } });
  await page.goto('/login?view=register');
  const pills = page.getByRole('radio');
  await expect(pills.nth(2)).toContainText('ملابس جاهزة', { timeout: 20_000 });
  const pill = page.getByRole('radio', { name: /ملابس جاهزة/ });
  await expect(pill).toBeEnabled();
  await expect(pill).not.toContainText('قريباً');
  await pill.click();
  await page.getByLabel(/^الاسم الكامل/).fill('ريم صاحبة المحل');
  await page.getByLabel(/^رقم الجوال/).fill(`05${unique().slice(-8)}`);
  await page.getByLabel(/^البريد الإلكتروني/).fill(email);
  await page.getByLabel(/^كلمة المرور/).first().fill(TEST_PASSWORD);
  await page.getByRole('checkbox').check();
  await page.screenshot({ path: `${SHOTS}/1-sign-up.png` });
  await page.getByRole('button', { name: 'إنشاء حساب' }).click();

  // 2. «الوصول السريع»: selling and stock, no order.
  await expect(page).toHaveURL(/\/start$/, { timeout: 40_000 });
  const { data: shop } = await db().from('tenants').select('id, vertical, enabled_modules').eq('owner_email', email).single();
  tenantId = shop!.id;
  expect(shop?.vertical).toBe('ready_made');
  expect(shop?.enabled_modules, 'no orders module').not.toContain('orders');
  await expect(page.locator('[data-tool="new_sale"]')).toBeVisible({ timeout: 20_000 });
  expect(await page.locator('[data-tool]').evaluateAll((els) => els.map((e) => e.getAttribute('data-tool'))))
    .toEqual(['new_sale', 'add_product', 'stock', 'shift']);
  found.push(...await workshopWords('الوصول السريع', page));
  await page.screenshot({ path: `${SHOTS}/2-start.png` });

  // 3. «إضافة منتج»: its size and colour first; no fabric, metre or yard.
  await page.locator('[data-tool="add_product"]').click();
  await expect(page).toHaveURL(/\/inventory\?do=add/);
  await expect(page.getByRole('radiogroup', { name: /نوع المنتج|قماش/ })).toHaveCount(0);
  const nameBoxes = page.getByPlaceholder(/اسم السمة/);
  await expect(nameBoxes.nth(0)).toHaveValue('المقاس', { timeout: 15_000 });
  await expect(nameBoxes.nth(1)).toHaveValue('اللون');
  found.push(...await workshopWords('إضافة منتج', page));
  await page.getByRole('textbox', { name: /اسم المنتج/ }).fill(PRODUCT);
  await page.getByRole('textbox', { name: /سعر الشراء/ }).fill('120');
  await page.getByRole('textbox', { name: /سعر البيع/ }).fill('250');
  // The stock received: 12 pieces, two of each size and colour.
  await page.getByRole('textbox', { name: 'الرصيد الافتتاحي' }).fill('12');
  const valueBoxes = page.getByPlaceholder(/قيمة/);
  for (const s of SIZES) { await valueBoxes.nth(0).fill(s); await valueBoxes.nth(0).press('Enter'); }
  for (const c of COLOURS) { await valueBoxes.nth(1).fill(c); await valueBoxes.nth(1).press('Enter'); }
  await page.getByRole('button', { name: 'توليد المتغيّرات' }).click();
  await expect(page.getByRole('textbox', { name: 'السعر', exact: true })).toHaveCount(6);
  await page.getByRole('button', { name: 'وزّع على السمات' }).click();
  await page.screenshot({ path: `${SHOTS}/3-product.png` });
  await page.getByRole('button', { name: /^تم ✓$/ }).click();
  await page.getByRole('button', { name: 'حفظ المنتج' }).click();

  // 4. «مبروك» for the first product.
  await expect(party(page)).toHaveAttribute('data-celebration', 'first_product', { timeout: 20_000 });
  await page.screenshot({ path: `${SHOTS}/4-first-product.png` });
  await party(page).getByRole('button', { name: 'لاحقاً' }).click();
  await expect.poll(variantStock, { timeout: 20_000, message: 'two of each' })
    .toEqual(Object.fromEntries(SIZES.flatMap((s) => COLOURS.map((c) => [`${s} - ${c}`, 2]))));

  // 5. A shift, and a sale of M black and L navy, by cash and card.
  await page.goto('/sales');
  await openPosShift(page);
  const search = page.getByPlaceholder('ابحث عن منتج أو باركود...');
  await expect(search).toBeVisible();
  for (const variant of ['M - أسود', 'L - كحلي']) {
    await search.fill(PRODUCT);
    await page.getByText(PRODUCT).first().click();
    const picker = page.getByRole('dialog', { name: PRODUCT });
    // A size and colour is chosen, then «إضافة للسلة» (VariantPickerModal): the choice alone adds nothing and the
    // window stays over the products (runs 52158503496 and 52179876796).
    await picker.getByRole('button', { name: new RegExp(variant) }).click();
    await picker.getByRole('button', { name: 'إضافة للسلة' }).click();
    await expect(picker).toBeHidden();
  }
  found.push(...await workshopWords('نقطة البيع', page));
  await page.keyboard.press('F8');
  await page.getByRole('button', { name: 'نقدي + شبكة' }).click();
  await page.locator('#pos-split-cash').fill('200');
  await page.screenshot({ path: `${SHOTS}/5-pay.png` });
  await page.keyboard.press('F9');

  let orderId = '';
  await expect.poll(async () => {
    const { data } = await db().from('orders').select('id').eq('tenant_id', tenantId).eq('kind', 'pos_sale');
    orderId = data?.[0]?.id ?? '';
    return data?.length ?? 0;
  }, { timeout: 20_000, message: 'the sale is saved' }).toBe(1);
  const { data: invoice } = await db().from('tax_invoices').select('invoice_number, invoice_hash').eq('order_id', orderId).single();
  expect(invoice?.invoice_hash, 'its tax invoice carries its hash').toBeTruthy();
  const { data: paid } = await db().from('payments').select('method, amount').eq('order_id', orderId);
  expect(new Set((paid || []).map((p) => p.method)), 'by cash and card').toEqual(new Set(['cash', 'network']));
  await expect.poll(async () => { const s = await variantStock(); return [s['M - أسود'], s['L - كحلي'], s['S - أسود']]; },
    { timeout: 20_000, message: 'taken from its own size and colour' }).toEqual([1, 1, 2]);

  // 6. The sale returned: each piece back on its own size and colour.
  await page.goto('/sales');
  await page.getByRole('button', { name: 'المرتجعات' }).first().click();
  await page.getByPlaceholder('أدخل رقم الفاتورة أو رقم جوال العميل للبحث...').fill(String(invoice!.invoice_number));
  await page.getByRole('button', { name: 'بحث' }).click();
  await page.getByPlaceholder('اكتب سبب الإرجاع هنا...').fill('مقاس غير مناسب');
  await page.getByRole('button', { name: 'تأكيد الإرجاع' }).first().click();
  await page.getByRole('dialog', { name: 'تأكيد عملية الإرجاع' }).getByRole('button').last().click();
  await expect.poll(async () => (await db().from('sales_returns').select('id').eq('order_id', orderId)).data?.length ?? 0,
    { timeout: 20_000, message: 'the return is recorded' }).toBe(1);
  await expect.poll(async () => { const s = await variantStock(); return [s['M - أسود'], s['L - كحلي']]; },
    { timeout: 20_000, message: 'back on its own size and colour' }).toEqual([2, 2]);

  // 7. The shift closed, the drawer counted.
  const { data: open } = await db().from('shifts').select('id').eq('tenant_id', tenantId).eq('status', 'open');
  const shiftId = open![0].id;
  await page.goto('/sales');
  await page.getByRole('button', { name: 'نقطة البيع (POS)' }).first().click();
  await page.getByRole('button', { name: 'إغلاق الوردية' }).first().click();
  const close = page.getByRole('dialog', { name: 'إغلاق الوردية' });
  const { data: balance } = await db().rpc('get_shift_cash_balance', { p_shift_id: shiftId });
  const expected = Number((Array.isArray(balance) ? balance[0] : balance as any)?.total ?? 0);
  // The sale was paid 200 cash + 300 card and returned whole, so the server's expected drawer can fall below zero,
  // which a count cannot type (run 52191386049: «تأكيد وإغلاق الوردية» stayed off). The drawer is counted as it is
  // (never below 0), and a difference gets its reason, as the screen asks.
  await close.getByRole('textbox', { name: 'صافي الكاش الفعلي بالدرج' }).fill(String(Math.max(expected, 0)));
  const reason = close.getByPlaceholder('أدخل سبباً تفصيلياً للفارق...');
  if (await reason.isVisible().catch(() => false)) await reason.fill('المرتجع انصرف كاش من الدرج');
  await close.getByRole('button', { name: 'تأكيد وإغلاق الوردية' }).click();
  await expect.poll(async () => (await db().from('shifts').select('status').eq('id', shiftId).single()).data?.status,
    { timeout: 20_000, message: 'the shift is closed' }).toBe('closed');

  // Nothing of made-to-measure work on its other screens.
  for (const route of ['/inventory', '/customers', '/reports', '/settings']) {
    await page.goto(route, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2500);
    found.push(...await workshopWords(route, page));
  }
  await page.goto('/reports');
  await expect(page.locator('#period-turnaround')).toHaveCount(0, { timeout: 20_000 });
  expect(found, 'words of made-to-measure work').toEqual([]);
});

test('the same shop on a 390 phone: its tools, its product screen and the POS fit', async ({ browser }) => {
  test.skip(!tenantId, 'the shop did not sign up');
  test.setTimeout(180_000);
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
  await signInAs(page, email);
  await page.goto('/start');
  await expect(page.locator('[data-tool="new_sale"]')).toBeVisible({ timeout: 20_000 });
  expect(await noSideScroll(page), '«الوصول السريع» does not scroll sideways').toBeLessThanOrEqual(1);
  await page.screenshot({ path: `${SHOTS}/390-start.png` });

  await page.locator('[data-tool="add_product"]').click();
  await expect(page.getByPlaceholder(/اسم السمة/).nth(0)).toHaveValue('المقاس', { timeout: 15_000 });
  expect(await noSideScroll(page), '«إضافة منتج» does not scroll sideways').toBeLessThanOrEqual(1);
  await page.screenshot({ path: `${SHOTS}/390-add-product.png` });

  await page.goto('/sales');
  await openPosShift(page);
  const search = page.getByPlaceholder('ابحث عن منتج أو باركود...');
  await expect(search).toBeVisible({ timeout: 20_000 });
  await search.fill(PRODUCT);
  await page.getByText(PRODUCT).first().click();
  await expect(page.getByRole('dialog', { name: PRODUCT }).getByRole('button', { name: /S - أسود/ })).toBeVisible();
  expect(await noSideScroll(page), 'the POS does not scroll sideways').toBeLessThanOrEqual(1);
  await page.screenshot({ path: `${SHOTS}/390-pos.png` });
});
