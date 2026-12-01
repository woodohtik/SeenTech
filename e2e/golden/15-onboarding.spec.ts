import { expect, test, type Page } from '@playwright/test';
import { db } from './db';
import { TEST_PASSWORD } from './fixtures';

// Golden path 15 (seen-full-live-audit-2026-12-02-task.md, H1): two new shops
// sign up one after the other and both finish the setup screen with its
// default choice, «مسجل في ضريبة القيمة المضافة».
// The second used to fail -- "duplicate key value violates unique constraint
// tenants_legacy_id_key" -- and stay locked in the setup screen: the database
// wrote the same settings text into a unique column for every such shop.
// Also here: «مسجل» needs its VAT number (M1), the city is saved (M2), and the
// owner keeps their own name (M3).

test.use({ viewport: { width: 1280, height: 900 } });

const unique = () => `${Date.now()}${Math.floor(Math.random() * 1000)}`;

async function signUp(page: Page, email: string, ownerName: string) {
  await page.addInitScript(() => { try { localStorage.setItem('hasSeenOnboarding', 'true'); } catch { /* none */ } });
  await page.goto('/login?view=register');
  await page.getByLabel(/^الاسم الكامل/).fill(ownerName);
  await page.getByLabel(/^رقم الجوال/).fill(`05${unique().slice(-8)}`);
  await page.getByLabel(/^البريد الإلكتروني/).fill(email);
  await page.getByLabel(/^كلمة المرور/).first().fill(TEST_PASSWORD);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'إنشاء حساب' }).click();
  await expect(page.locator('#onboarding-shopName')).toBeVisible({ timeout: 40_000 });
}

/** The setup screen, as a new owner fills it; the tax status left on its default. */
async function finishSetup(page: Page, shopName: string, vatNumber: string, city: string, opts: { tryWithoutVat?: boolean } = {}) {
  await page.locator('#onboarding-shopName').fill(shopName);
  const next = page.getByRole('button', { name: 'الخطوة التالية' });
  if (opts.tryWithoutVat) {
    // M1: registered (the default) and no number -- the step does not move on.
    await next.click();
    await expect(page.getByText('رقم الضريبة يجب أن يكون 15 رقم')).toBeVisible();
    await expect(page.locator('#onboarding-address')).toHaveCount(0);
  }
  await page.locator('#onboarding-taxNumber').fill(vatNumber);
  await next.click();

  await page.locator('#onboarding-address').fill('شارع العليا، مبنى 12');
  await page.locator('#onboarding-city').fill(city);
  await next.click();

  await page.getByRole('button', { name: 'إتمام الإعداد' }).click();
  // Out of the setup screen, into the app.
  await expect(page.locator('#onboarding-shopName')).toHaveCount(0, { timeout: 40_000 });
  await expect(page.getByText('لوحة التحكم').first()).toBeVisible({ timeout: 40_000 });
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
  await finishSetup(one, 'محل الإعداد الأول', '310000000000013', 'الرياض', { tryWithoutVat: true });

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
