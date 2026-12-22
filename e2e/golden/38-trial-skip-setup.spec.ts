import { expect, test, type Page } from '@playwright/test';
import { db } from './db';
import { TEST_PASSWORD } from './fixtures';

// Golden path 38 (seen-trial-skip-setup-task.md): a new shop on the free plan works before its
// setup. Sign-up asks for its activity; then «الوصول السريع», with no setup screen and no PIN.
// After its first order, the «أكمل تهيئة حسابك» bar; «أكمل الآن» opens the setup in the shell;
// once saved, the bar goes and the PIN is asked. A shop that subscribes to a paid plan with its
// setup unfinished must finish it first.

test.use({ viewport: { width: 1280, height: 900 } });

const unique = () => `${Date.now()}${Math.floor(Math.random() * 1000)}`;
/** A throw-away PIN for the throw-away shops of this path (the local test database). */
const SETUP_PIN = '4826';
const bar = (page: Page) => page.locator('[data-setup-pending="trial"]');

// The shots go where CI uploads them on every run (artifact golden-screens, folder trial-setup).
const SHOTS = 'golden-screens/trial-setup';

async function signUp(page: Page, email: string, ownerName: string, shot?: string) {
  await page.addInitScript(() => { try { localStorage.setItem('hasSeenOnboarding', 'true'); } catch { /* none */ } });
  await page.goto('/login?view=register&vertical=mens_tailoring');
  await page.getByLabel(/^الاسم الكامل/).fill(ownerName);
  await page.getByLabel(/^رقم الجوال/).fill(`05${unique().slice(-8)}`);
  // The activity, after the phone: one pill per activity, the link's one chosen.
  const group = page.getByRole('radiogroup', { name: /نشاط محلك/ });
  await expect(group).toBeVisible();
  await expect(group.getByRole('radio', { name: 'خياطة رجالية' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByText('يحدد الأقسام اللي تطلع لك. ولو تبي تغيّره بعدين، الدعم يغيّره لك.')).toBeVisible();
  await page.getByLabel(/^البريد الإلكتروني/).fill(email);
  await page.getByLabel(/^كلمة المرور/).first().fill(TEST_PASSWORD);
  await page.getByRole('checkbox').check();
  if (shot) await page.screenshot({ path: `${SHOTS}/${shot}`, fullPage: true });
  await page.getByRole('button', { name: 'إنشاء حساب' }).click();
}

async function shopOf(email: string) {
  const { data } = await db().from('tenants').select('id, name, vertical, owner_uid').eq('owner_email', email).single();
  return data!;
}

test('free plan: «الوصول السريع» first, the bar after the first order, the setup, then the PIN', async ({ page }) => {
  test.setTimeout(240_000);
  const email = `trial-${unique()}@golden.test`;
  await signUp(page, email, 'ناصر صاحب المحل', '1-signup-activity.png');

  // No setup screen and no PIN: straight to «الوصول السريع».
  await expect(page).toHaveURL(/\/start$/, { timeout: 40_000 });
  await expect(page.locator('#onboarding-shopName')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'إعداد أمان النظام' })).toHaveCount(0);
  // No order yet: no bar.
  await expect(bar(page)).toHaveCount(0);

  const shop = await shopOf(email);
  expect([shop.name, shop.vertical]).toEqual(['ناصر صاحب المحل', 'mens_tailoring']);
  const { data: owner } = await db().from('staff').select('must_change_pin').eq('uid', shop.owner_uid as string).single();
  expect(owner?.must_change_pin, 'no PIN before the setup').toBe(false);

  // The first order (written here: the order screen has its own paths).
  const { data: branch } = await db().from('branches').select('id').eq('tenant_id', shop.id).limit(1).single();
  const { error } = await db().from('orders').insert({
    tenant_id: shop.id, customer_name: 'عميل أول', order_number: 1, branch_id: branch!.id, kind: 'tailoring',
    delivery_date: new Date(Date.now() + 7 * 86400000).toISOString(), total_amount: 0, paid_amount: 0,
  });
  if (error) throw new Error(`order: ${error.message}`);

  // The bar, on the next page at the latest.
  await page.goto('/orders');
  await expect(bar(page)).toBeVisible({ timeout: 40_000 });
  await expect(bar(page).getByText('أكمل تهيئة حسابك')).toBeVisible();
  await expect(bar(page).getByText(/باقي 3 خطوات/)).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/2-trial-bar-desktop.png` });

  // «أكمل الآن»: the setup in the shell, filled with what the shop has, with «لاحقاً».
  await bar(page).getByRole('button', { name: 'أكمل الآن' }).click();
  await expect(page).toHaveURL(/\/setup$/);
  await expect(page.locator('#onboarding-shopName')).toHaveValue('ناصر صاحب المحل');
  await expect(page.getByTestId('onboarding-vertical-locked')).toContainText('خياطة رجالية');
  await page.getByRole('button', { name: 'لاحقاً' }).click();
  await expect(page).toHaveURL(/\/orders$/);
  await expect(bar(page)).toBeVisible();

  await bar(page).getByRole('button', { name: 'أكمل الآن' }).click();
  await page.locator('#onboarding-shopName').fill('محل ناصر للخياطة');
  await page.locator('#onboarding-taxNumber').fill('310000000000033');
  const next = page.getByRole('button', { name: 'الخطوة التالية' });
  await next.click();
  await page.locator('#onboarding-address').fill('شارع التحلية');
  await page.locator('#onboarding-city').fill('الرياض');
  await next.click();
  await page.getByRole('button', { name: 'إتمام الإعداد' }).click();

  // Saved: the PIN, then the app without the bar.
  await expect(page.getByRole('heading', { name: 'إعداد أمان النظام' })).toBeVisible({ timeout: 40_000 });
  await page.getByRole('textbox', { name: 'أدخل رمز الدخول الجديد (4 أرقام)' }).fill(SETUP_PIN);
  await page.getByRole('textbox', { name: 'تأكيد الرمز السري' }).fill(SETUP_PIN);
  await page.getByRole('button', { name: 'حفظ وتفعيل رمز الموظف' }).click();
  await expect(page.getByRole('heading', { name: 'إعداد أمان النظام' })).toHaveCount(0, { timeout: 40_000 });
  await page.goto('/orders');
  await expect(page.getByRole('heading', { level: 2 }).first()).toBeVisible({ timeout: 40_000 });
  await expect(bar(page)).toHaveCount(0);
  const { data: request } = await db().from('tailor_requests').select('onboarding_step').eq('uid', shop.owner_uid as string).single();
  expect(request?.onboarding_step).toBe(4);
  const { data: saved } = await db().from('tenants').select('name, vertical').eq('id', shop.id).single();
  expect(saved).toEqual({ name: 'محل ناصر للخياطة', vertical: 'mens_tailoring' });
});

test('the bar on the phone: its button under the words, the whole width', async ({ browser }) => {
  test.setTimeout(180_000);
  const page = await (await browser.newContext({ viewport: { width: 400, height: 860 } })).newPage();
  const email = `trial-phone-${unique()}@golden.test`;
  await signUp(page, email, 'بندر صاحب المحل');
  await expect(page).toHaveURL(/\/start$/, { timeout: 40_000 });
  const shop = await shopOf(email);
  const { data: branch } = await db().from('branches').select('id').eq('tenant_id', shop.id).limit(1).single();
  await db().from('orders').insert({
    tenant_id: shop.id, customer_name: 'عميل أول', order_number: 1, branch_id: branch!.id, kind: 'tailoring',
    delivery_date: new Date(Date.now() + 7 * 86400000).toISOString(), total_amount: 0, paid_amount: 0,
  });
  await page.goto('/start');
  await expect(bar(page)).toBeVisible({ timeout: 40_000 });
  const box = (await bar(page).boundingBox())!;
  const btn = (await bar(page).getByRole('button', { name: 'أكمل الآن' }).boundingBox())!;
  const title = (await bar(page).getByText('أكمل تهيئة حسابك').boundingBox())!;
  expect(btn.y, 'the button under the words').toBeGreaterThan(title.y + title.height - 1);
  expect(btn.width, 'the whole width').toBeGreaterThan(box.width - 40);
  await page.screenshot({ path: `${SHOTS}/3-trial-bar-phone.png` });
});

test('subscribed with the setup unfinished: the setup first, orange, no «لاحقاً»', async ({ page }) => {
  test.setTimeout(180_000);
  const email = `trial-paid-${unique()}@golden.test`;
  await signUp(page, email, 'ماجد صاحب المحل');
  await expect(page).toHaveURL(/\/start$/, { timeout: 40_000 });
  const shop = await shopOf(email);
  // What admin_activate_plan writes for a paid plan (it runs for the super admin only).
  const { error } = await db().from('tenants').update({
    plan_id: 'basic', status: 'active', subscription_status: 'active', is_trial: false,
    subscription_end_date: new Date(Date.now() + 365 * 86400000).toISOString(),
  }).eq('id', shop.id);
  if (error) throw new Error(`activate: ${error.message}`);

  await page.reload();
  await expect(page.locator('[data-setup-pending="required"]')).toBeVisible({ timeout: 40_000 });
  await expect(page.getByText('اشتراكك فعّال، كمّل تهيئة حسابك')).toBeVisible();
  await expect(page.locator('#onboarding-shopName')).toBeVisible();
  await expect(page.getByRole('button', { name: 'لاحقاً' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /تسجيل الخروج/ })).toBeVisible();
  // No other page.
  await page.goto('/orders');
  await expect(page.locator('#onboarding-shopName')).toBeVisible({ timeout: 40_000 });
  await page.screenshot({ path: `${SHOTS}/4-required-setup.png` });
});
