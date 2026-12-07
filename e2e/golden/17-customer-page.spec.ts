import { expect, test } from '@playwright/test';
import { db } from './db';
import { SHOP } from './fixtures';
import { signIn } from './helpers';

// Golden path 17 (seen-customer-page-style-prefs-home-tab-task.md, phases 4
// and 5): «إضافة عميل» is a page; the owner adds a customer with «قلاب» and
// «سعودي» as preferences (from the thobe's neck, seen-thobe-tap-style-prefs-task.md);
// a new order for them comes filled with them, drawn on its line's thobe; the
// edit page shows them folded and «مسح التفضيلات» takes them away. Checked
// in the database. The customer is deleted afterwards.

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

  await form.getByLabel(/الاسم الكامل/).fill(NEW.name);
  await form.getByLabel(/رقم الهاتف/).fill(NEW.phone);
  const prefs = form.getByRole('button', { name: /^تفضيلات التفصيل/ });
  await expect(prefs).toHaveAttribute('aria-expanded', 'false');
  await expect(form.getByText('ما فيه تفضيلات مختارة')).toBeVisible();
  // seen-thobe-tap-style-prefs-task.md, phase 3 (7 December): pressing the thobe's neck on the
  // measurement drawing opens a window with the neck's options only; the side card stays the summary.
  await form.locator('[data-zone="neck"]').first().dispatchEvent('click');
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
  await expect(prefs).toHaveAttribute('aria-expanded', 'false');
  // The chosen one in the summary opens its part's window again; Esc closes the window, not the page.
  await form.locator('[data-style-choice="collarType"]').click();
  await expect(neck).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 2, name: 'إضافة عميل جديد' })).toBeVisible();
  // The cut: the thobe's body.
  await form.locator('[data-zone="cutting"]').first().dispatchEvent('click');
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
  // seen-order-flow-customer-first-task.md, phase 4: the piece's own page -- its thobe drawn with them,
  // the neck pressed opens the neck's window, and the whole list is one press away.
  await order.getByRole('button', { name: 'المقاسات والتفضيلات' }).first().click();
  const piece = page.getByRole('region', { name: /^المقاسات والتفضيلات: / });
  await expect(piece.getByText(NEW.name)).toBeVisible();
  await expect(piece.locator('[data-collar="classic"]').first()).toBeAttached();
  await piece.locator('[data-zone="neck"]').first().dispatchEvent('click');
  const lineNeck = page.getByRole('dialog', { name: 'تفضيلات الرقبة' });
  await expect(lineNeck.getByRole('button', { name: 'قلاب', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await lineNeck.getByRole('button', { name: 'تم', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await piece.getByRole('button', { name: 'عرض كل الخيارات' }).first().click();
  // The whole list is a window now (seen-quick-start-and-no-scroll-order-task.md, phase 4).
  await expect(page.getByRole('dialog', { name: 'تفضيلات هذي القطعة' }).locator('button[aria-pressed="true"]').filter({ hasText: 'سعودي' }).first()).toBeVisible();

  // The edit page shows them folded; «مسح التفضيلات» and a save take them away.
  await page.goto(`/customers/${added.id}/edit`);
  await expect(page.getByRole('heading', { level: 2, name: 'تعديل بيانات العميل' })).toBeVisible({ timeout: 15_000 });
  await expect(form.getByText('2 مختارة')).toBeVisible();
  await expect(form.getByText(/نوع الرقبة:\s*قلاب/)).toBeVisible();
  await form.getByRole('button', { name: /^تفضيلات التفصيل/ }).click();
  await form.getByRole('button', { name: 'مسح التفضيلات' }).click();
  await form.getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect(page).toHaveURL(/\/customers$/, { timeout: 20_000 });
  const cleared = await savedRow();
  expect(STYLE_KEYS.filter((k) => k in cleared.measurements), 'no preference left').toEqual([]);
});
