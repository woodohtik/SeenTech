import { expect, test, type Page } from '@playwright/test';
import { db } from './db';
import { TEST_PASSWORD } from './fixtures';

// Golden path 15 (seen-full-live-audit-2026-12-02-task.md, H1): two new shops
// sign up one after the other and both finish the setup screen with its
// default choice, «مسجل في ضريبة القيمة المضافة».
// The second used to fail -- "duplicate key value violates unique constraint
// tenants_legacy_id_key" -- and stay locked in the setup screen: the database
// wrote the same settings text into a unique column for every such shop.
// Also here: «مسجل» needs its VAT number (M1), the city is saved (M2), the
// owner keeps their own name (M3), a refresh keeps what was typed and the
// step (M4), the fields of a row and the two footer buttons are 48 high
// (T1, T2), and the screen is Seen's own (T12).
// Since seen-trial-skip-setup-task.md the setup is reached from /setup (the shop works before it).

test.use({ viewport: { width: 1280, height: 900 } });

const unique = () => `${Date.now()}${Math.floor(Math.random() * 1000)}`;
/** A throw-away PIN for the throw-away shops of this path (the local test database). */
const SETUP_PIN = '4826';

async function signUp(page: Page, email: string, ownerName: string) {
  await page.addInitScript(() => { try { localStorage.setItem('hasSeenOnboarding', 'true'); } catch { /* none */ } });
  await page.goto('/login?view=register');
  await page.getByLabel(/^الاسم الكامل/).fill(ownerName);
  await page.getByLabel(/^رقم الجوال/).fill(`05${unique().slice(-8)}`);
  await page.getByLabel(/^البريد الإلكتروني/).fill(email);
  await page.getByLabel(/^كلمة المرور/).first().fill(TEST_PASSWORD);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'إنشاء حساب' }).click();
  // seen-trial-skip-setup-task.md: a free-plan shop opens on «الوصول السريع»; its setup is on /setup.
  await expect(page).toHaveURL(/\/start$/, { timeout: 40_000 });
  await page.goto('/setup');
  await expect(page.locator('#onboarding-shopName')).toBeVisible({ timeout: 40_000 });
}

/** The setup screen, as a new owner fills it; the tax status left on its default. */
async function finishSetup(page: Page, shopName: string, vatNumber: string, city: string, opts: { tryWithoutVat?: boolean; look?: boolean } = {}) {
  await page.locator('#onboarding-shopName').fill(shopName);
  const next = page.getByRole('button', { name: 'الخطوة التالية' });
  const height = async (target: ReturnType<Page['locator']>) => Math.round((await target.boundingBox())!.height);
  if (opts.look) {
    // T12: Seen's logo, not a second identity. The setup's own logo: /setup opens inside the app,
    // so the sidebar's logo is on the page too (seen-trial-skip-setup-task.md).
    await expect(page.locator('#tour-dashboard-container img[src="/Logo.svg"]')).toBeVisible();
    await expect(page.getByText('Seen System')).toHaveCount(0);
    // T1: the boxes of a row are the same height (they were 48 beside 54).
    const boxes = [
      page.locator('.group', { has: page.locator('#onboarding-shopName') }),
      page.locator('.group', { has: page.locator('#onboarding-phone') }),
      page.locator('.group', { has: page.locator('#onboarding-taxNumber') }),
      page.getByRole('button', { name: 'مسجل في ضريبة القيمة المضافة' }),
    ];
    for (const box of boxes) expect(await height(box), 'a field of the first step').toBe(48);
  }
  if (opts.tryWithoutVat) {
    // M1: registered (the default) and no number -- the step does not move on.
    await next.click();
    await expect(page.getByText('الرقم الضريبي 15 رقماً يبدأ وينتهي بـ 3')).toBeVisible();
    await expect(page.locator('#onboarding-address')).toHaveCount(0);
  }
  await page.locator('#onboarding-taxNumber').fill(vatNumber);
  await next.click();

  if (opts.look) {
    // The map claims nothing before it is touched.
    await expect(page.getByTestId('onboarding-map-hint')).toBeVisible();
    await expect(page.getByText('تم تحديد الموقع يدوياً')).toHaveCount(0);
    // seen-onboarding-current-location-task.md: «موقعي الحالي» -- the browser allows it and says where the shop
    // is; OpenStreetMap's answer is fixed here (CI does not ask an outside service). The map is chosen, the
    // address and the city fill in, and the card says how sure it is. The owner's own text comes after.
    await page.context().grantPermissions(['geolocation'], { origin: new URL(page.url()).origin });
    await page.context().setGeolocation({ latitude: 24.7743, longitude: 46.7386, accuracy: 25 });
    await page.route('https://nominatim.openstreetmap.org/**', (route) => route.fulfill({
      json: { display_name: 'طريق الملك فهد، العليا، الرياض', address: { city: 'الرياض' } },
    }));
    await page.getByRole('button', { name: 'موقعي الحالي' }).click();
    await expect(page.getByText('دقته تقريباً 25 م')).toBeVisible();
    await expect(page.getByText('مو بالضبط؟ اسحب الدبوس أو اضغط مكانه الصح')).toBeVisible();
    await expect(page.locator('#onboarding-address')).toHaveValue('طريق الملك فهد، العليا، الرياض');
    await expect(page.locator('#onboarding-city')).toHaveValue('الرياض');
    await expect(page.getByTestId('onboarding-map-hint')).toHaveCount(0);
  }

  await page.locator('#onboarding-address').fill('شارع العليا، مبنى 12');
  await page.locator('#onboarding-city').fill(city);
  if (opts.look) {
    await expect(page.locator('#onboarding-country')).toHaveValue('السعودية');
    // T2: «رجوع» is a button as tall as the primary one.
    expect(await height(page.getByRole('button', { name: 'رجوع' })), '«رجوع»').toBe(48);
    expect(await height(next), '«الخطوة التالية»').toBe(48);
    // M4: a refresh keeps the step and what was typed.
    await expect.poll(() => page.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith('seen.onboarding.draft.')
      && (localStorage.getItem(k) || '').includes('مبنى 12')))).toBe(true);
    await page.reload();
    await expect(page.locator('#onboarding-address')).toHaveValue('شارع العليا، مبنى 12', { timeout: 40_000 });
    await expect(page.locator('#onboarding-city')).toHaveValue(city);
  }
  await next.click();

  await page.getByRole('button', { name: 'إتمام الإعداد' }).click();
  // Out of the setup screen: the owner sets their PIN, then the app.
  await expect(page.locator('#onboarding-shopName')).toHaveCount(0, { timeout: 40_000 });
  await expect(page.getByRole('heading', { name: 'إعداد أمان النظام' })).toBeVisible({ timeout: 40_000 });
  await page.getByRole('textbox', { name: 'أدخل رمز الدخول الجديد (4 أرقام)' }).fill(SETUP_PIN);
  await page.getByRole('textbox', { name: 'تأكيد الرمز السري' }).fill(SETUP_PIN);
  await page.getByRole('button', { name: 'حفظ وتفعيل رمز الموظف' }).click();
  // The app's first page, «الرئيسية» since seen-customer-page-style-prefs-home-tab-task.md (was «لوحة التحكم»).
  await expect(page.getByRole('heading', { level: 2, name: 'الرئيسية' }).first()).toBeVisible({ timeout: 40_000 });
  // M9: a shop that is not ours for trials sees no test-data tools.
  await expect(page.getByText('حذف البيانات التجريبية')).toBeHidden();
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('seen.onboarding.draft.'))),
    'a finished setup leaves no draft').toEqual([]);
}

async function shopOf(email: string) {
  const { data } = await db().from('tenants')
    .select('id, name, city, vat_number, is_tax_enabled, legacy_id, tax_settings, owner_uid')
    .eq('owner_email', email).single();
  return data!;
}

test('two new shops, both registered for VAT, both finish the setup and reach the app', async ({ browser }) => {
  test.setTimeout(240_000);
  const firstEmail = `setup-one-${unique()}@golden.test`;
  const secondEmail = `setup-two-${unique()}@golden.test`;

  const one = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  await signUp(one, firstEmail, 'سالم صاحب المحل');
  await finishSetup(one, 'محل الإعداد الأول', '310000000000013', 'الرياض', { tryWithoutVat: true, look: true });

  const two = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  const consoleErrors: string[] = [];
  two.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  await signUp(two, secondEmail, 'فهد صاحب المحل');
  await finishSetup(two, 'محل الإعداد الثاني', '310000000000023', 'جدة');
  expect(consoleErrors.filter((e) => /tenants_legacy_id_key|Onboarding failed/.test(e)), 'the second shop saved').toEqual([]);

  const a = await shopOf(firstEmail);
  const b = await shopOf(secondEmail);
  for (const shop of [a, b]) {
    expect(shop.is_tax_enabled, 'VAT on').toBe(true);
    expect(shop.legacy_id, 'no settings text in the unique column').toBeNull();
    expect((shop.tax_settings as { enabled?: boolean } | null)?.enabled).toBe(true);
  }
  expect([a.name, a.city, a.vat_number]).toEqual(['محل الإعداد الأول', 'الرياض', '310000000000013']);
  expect([b.name, b.city, b.vat_number]).toEqual(['محل الإعداد الثاني', 'جدة', '310000000000023']);

  // M3: the owner keeps their own name; the setup is marked finished.
  const { data: owner } = await db().from('staff').select('name, role').eq('uid', b.owner_uid as string).single();
  expect(owner).toEqual({ name: 'فهد صاحب المحل', role: 'owner' });
  const { data: request } = await db().from('tailor_requests').select('onboarding_step').eq('uid', b.owner_uid as string).single();
  expect(request?.onboarding_step).toBe(4);
});
