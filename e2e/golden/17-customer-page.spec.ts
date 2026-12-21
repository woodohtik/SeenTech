import { expect, test } from '@playwright/test';
import { db } from './db';
import { expectNoPageScroll } from './fitGuard';
import { SHOP } from './fixtures';
import { signIn, orderTab } from './helpers';

// Golden path 17 (seen-customer-page-style-prefs-home-tab-task.md, phases 4
// and 5; seen-customer-page-no-scroll-task.md, phase 3): «إضافة عميل» is a
// page the window's height -- it never scrolls; the owner adds a customer with
// «قلاب» and «سعودي» as preferences (from the thobe's neck and body in the
// preferences' box, seen-thobe-tap-style-prefs-task.md); a new order for them
// comes filled with them, drawn on its line's thobe; the edit page counts them
// and «مسح» takes them away. Checked in the database. The customer is deleted
// afterwards.

test.use({ viewport: { width: 1440, height: 900 } });

const NEW = { name: 'عميل صفحة العملاء', phone: '0504445566' };
const STYLE_KEYS = ['collarType', 'cuffType', 'pocketType', 'chestStyle', 'shoulderStyle', 'cuttingType', 'collarPadding',
  'closureType', 'closureVisibility', 'collarTip', 'pocketShape', 'cuffStyle', 'jabzorShape'];

const removeCustomer = () => db().from('customers').delete().eq('tenant_id', SHOP.tenantId).eq('name', NEW.name);
test.beforeAll(removeCustomer);
test.afterAll(removeCustomer);

const savedRow = async () => {
  const { data } = await db().from('customers').select('id, measurements').eq('tenant_id', SHOP.tenantId).eq('name', NEW.name).single();
  return data as { id: string; measurements: Record<string, unknown> };
};

test('the customer page: add with preferences, an order filled with them, cleared on edit', async ({ page }) => {
  test.setTimeout(150_000);
  await signIn(page, 'owner');
  await page.goto('/customers');
  await page.getByRole('button', { name: 'إضافة عميل جديد' }).first().click();

  // A page: its address, its title, no window.
  await expect(page).toHaveURL(/\/customers\/new$/);
  await expect(page.getByRole('heading', { level: 2, name: 'إضافة عميل جديد' })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const form = page.locator('form[data-customer-form]');

  await expectNoPageScroll(page, 'a new customer');

  await form.getByLabel(/الاسم الكامل/).fill(NEW.name);
  await form.getByLabel(/رقم الهاتف/).fill(NEW.phone);
  // seen-order-inline-customer-task.md, item 4: the measurements open on «رسومي» (the preferences around its thobe);
  // this path is the preferences' own box, beside the measurements in «بيانات ورسم».
  const views = form.locator('[data-measure-views]');
  await expect(views.getByRole('tab', { name: /^رسومي/ })).toHaveAttribute('aria-selected', 'true');
  await views.getByRole('tab', { name: /^بيانات ورسم/ }).click();
  const prefs = form.locator('[data-measure-panel]');
  await expect(prefs.getByText('تفضيلات التفصيل (0)')).toBeVisible();
  // seen-thobe-tap-style-prefs-task.md, phase 3 (7 December): pressing the thobe's neck
  // opens a window with the neck's options only.
  await prefs.locator('[data-zone="neck"]').first().dispatchEvent('click');
  const neck = page.getByRole('dialog', { name: 'تفضيلات الرقبة' });
  await expect(neck).toBeVisible();
  await expect(neck.getByRole('group', { name: 'نوع الرقبة' })).toBeVisible();
  await expect(neck.getByRole('group', { name: 'نوع التفصيل' })).toHaveCount(0);
  await neck.getByRole('button', { name: 'قلاب', exact: true }).click();
  // The window stays open, and the drawing follows the choice (the page's thobe and the close-up).
  await expect(form.locator('[data-collar="classic"]').first()).toBeAttached();
  await expect(neck.locator('[data-style-preview] [data-collar="classic"]')).toBeAttached();
  await neck.getByRole('button', { name: 'تم', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(prefs.getByText('تفضيلات التفصيل (1)')).toBeVisible();
  // The neck again; Esc closes the window, not the page.
  await prefs.locator('[data-zone="neck"]').first().dispatchEvent('click');
  await expect(neck).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 2, name: 'إضافة عميل جديد' })).toBeVisible();
  // The cut: the thobe's body.
  await prefs.locator('[data-zone="cutting"]').first().dispatchEvent('click');
  const cut = page.getByRole('dialog', { name: 'تفضيلات التفصيل' });
  await cut.getByRole('button', { name: 'سعودي', exact: true }).click();
  await cut.getByRole('button', { name: 'تم', exact: true }).click();
  await form.getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect(page).toHaveURL(/\/customers$/, { timeout: 20_000 });

  const added = await savedRow();
  expect(added.measurements).toMatchObject({ collarType: 'classic', cuttingType: 'saudi' });
  const chosen = STYLE_KEYS.filter((k) => typeof added.measurements[k] === 'string' && added.measurements[k] !== '');
  expect(chosen.sort(), 'only what was chosen').toEqual(['collarType', 'cuttingType']);

  // A new order for the customer is filled with them (not saved).
  await page.goto(`/orders/new?from=customers&customerId=${added.id}`);
  const order = page.getByRole('region', { name: 'إنشاء طلب جديد' });
  await expect(order.getByText(`تم تعبئة تفضيلات ${NEW.name}`)).toBeVisible({ timeout: 15_000 });
  // seen-order-measure-inline-task.md: the preferences are on the order's page -- the thobe drawn with them,
  // the neck pressed opens the neck's window, and the whole list is one press away.
  await expect(order.getByRole('group', { name: 'العميل' })).toContainText(NEW.name);
  await orderTab(order, 'prefs');
  await expect(order.locator('[data-collar="classic"]').first()).toBeAttached();
  await order.locator('[data-zone="neck"]').first().dispatchEvent('click');
  const lineNeck = page.getByRole('dialog', { name: 'تفضيلات الرقبة' });
  await expect(lineNeck.getByRole('button', { name: 'قلاب', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await lineNeck.getByRole('button', { name: 'تم', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await order.getByRole('button', { name: 'عرض كل الخيارات' }).first().click();
  // The whole list is a window now (seen-quick-start-and-no-scroll-order-task.md, phase 4).
  await expect(page.getByRole('dialog', { name: 'تفضيلات هذي القطعة' }).locator('button[aria-pressed="true"]').filter({ hasText: 'سعودي' }).first()).toBeVisible();

  // The edit page counts them, beside the measurements, and still does not scroll; «مسح» and a save take them away.
  await page.goto(`/customers/${added.id}/edit`);
  await expect(page.getByRole('heading', { level: 2, name: 'تعديل بيانات العميل' })).toBeVisible({ timeout: 15_000 });
  await views.getByRole('tab', { name: /^بيانات ورسم/ }).click();
  await expect(prefs.getByText('تفضيلات التفصيل (2)')).toBeVisible();
  await expectNoPageScroll(page, 'the edit page');
  await prefs.getByRole('button', { name: 'مسح', exact: true }).click();
  await expect(prefs.getByText('تفضيلات التفصيل (0)')).toBeVisible();
  await form.getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect(page).toHaveURL(/\/customers$/, { timeout: 20_000 });
  const cleared = await savedRow();
  expect(STYLE_KEYS.filter((k) => k in cleared.measurements), 'no preference left').toEqual([]);
});
