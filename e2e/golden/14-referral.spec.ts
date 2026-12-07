import { expect, test, type Page } from '@playwright/test';
import { db } from './db';
import { SHOP, TEST_PASSWORD } from './fixtures';
import { signIn } from './helpers';

// Golden path 14 (seen-referral-program-fix-unify-task.md, phases 1 and 5):
// the referral link's code survives the landing page's buttons and browsing
// first; a shop signing up from it is recorded, credited on its first
// payment, and the referrer sees the reward and the shop's name and asks for
// a transfer of exactly the minimum. The same for a partner.
// (Processing a withdrawal needs a platform admin, not in the fixtures: the
// refusal and the payment are in supabase/tests/referral_withdrawals_test.sql.)
//
// Put back afterwards: the shop's code, wallet, referrals and withdrawals.

test.use({ viewport: { width: 1280, height: 900 } });

const SHOP_CODE = 'S0E0001';
const STORAGE_KEY = 'seen.referral.pending';
let originalCode: string | null = null;

test.beforeAll(async () => {
  const { data } = await db().from('tenants').select('referral_code').eq('id', SHOP.tenantId).single();
  originalCode = (data?.referral_code as string | null) ?? null;
  await db().from('tenants').update({ referral_code: SHOP_CODE }).eq('id', SHOP.tenantId);
});

test.afterAll(async () => {
  const sb = db();
  await sb.from('withdrawal_requests').delete().eq('tenant_id', SHOP.tenantId);
  await sb.from('referrals').delete().eq('referrer_tenant_id', SHOP.tenantId);
  await sb.from('referral_wallets').delete().eq('tenant_id', SHOP.tenantId);
  await sb.from('tenants').update({ referral_code: originalCode }).eq('id', SHOP.tenantId);
});

const unique = () => `${Date.now()}${Math.floor(Math.random() * 1000)}`;

/** The shop sign-up form, as a new owner fills it. */
async function signUpShop(page: Page, email: string, name: string) {
  await page.getByLabel(/^الاسم الكامل/).fill(name);
  await page.getByLabel(/^رقم الجوال/).fill(`05${unique().slice(-8)}`);
  await page.getByLabel(/^البريد الإلكتروني/).fill(email);
  await page.getByLabel(/^كلمة المرور/).first().fill(TEST_PASSWORD);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'إنشاء حساب' }).click();
}

async function tenantByOwnerEmail(email: string): Promise<string> {
  for (let i = 0; i < 40; i++) {
    const { data } = await db().from('tenants').select('id').eq('owner_email', email).maybeSingle();
    if (data?.id) return data.id as string;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`no shop for ${email}`);
}

async function payFirstSubscription(tenantId: string) {
  await db().from('tenants').update({ subscription_status: 'active', is_trial: false }).eq('id', tenantId);
  const { error } = await db().from('saas_subscription_payments').insert({ tenant_id: tenantId, amount: 1150 });
  expect(error, 'the payment is recorded').toBeNull();
}

test('a shop\'s link: the landing page\'s button keeps the code; signed up, paid, credited; a transfer of the minimum', async ({ page }) => {
  test.setTimeout(180_000);
  // 1. The landing page's register button carries the code (it used to drop it).
  await page.goto(`/?ref=${SHOP_CODE}`);
  await page.locator('#seen-landing a[data-track="cta_hero"]').click();
  await expect(page).toHaveURL(new RegExp(`/login\\?view=register&ref=${SHOP_CODE}`));
  // The button is a real link now (pressed here before the app has started): the sign-up
  // screen keeps the code once it is up, so the read waits for it.
  await expect.poll(async () => (await page.evaluate((k) => localStorage.getItem(k), STORAGE_KEY)) ?? '').toContain(SHOP_CODE);

  // 2. A new shop signs up through the real form: the referral is recorded, pending.
  const email = `ref-shop-${unique()}@golden.test`;
  await signUpShop(page, email, 'محل من الرابط');
  const newShop = await tenantByOwnerEmail(email);
  await expect.poll(async () => (await db().from('referrals').select('status').eq('referred_tenant_id', newShop).maybeSingle()).data?.status,
    { timeout: 20_000 }).toBe('pending');
  expect(await page.evaluate((k) => localStorage.getItem(k), STORAGE_KEY), 'cleared once recorded').toBeNull();

  // 3. Its first payment credits the referrer.
  await payFirstSubscription(newShop);
  const { data: ref } = await db().from('referrals').select('status, reward_amount').eq('referred_tenant_id', newShop).single();
  expect(ref?.status).toBe('credited');

  // 4. The referrer sees it, with the shop's name, and asks for exactly the minimum.
  await db().from('referral_wallets').update({ balance: 1000 }).eq('tenant_id', SHOP.tenantId);
  const owner = await page.context().browser()!.newPage();
  await signIn(owner, 'owner');
  await owner.goto('/referral');
  await expect(owner.getByText('محل من الرابط')).toBeVisible();
  await owner.getByRole('button', { name: /اطلب تحويل المبلغ/ }).click();
  const dialog = owner.getByRole('dialog');
  await dialog.getByLabel('اسم المستفيد').fill('صاحب المحل');
  await dialog.getByLabel('رقم الآيبان (IBAN)').fill('SA03 8000 0000 6080 1016 7519');
  await dialog.getByRole('button', { name: 'إرسال الطلب' }).click();
  await expect(dialog).toBeHidden({ timeout: 20_000 });
  // The page lists the request once it is in; read it back the same way.
  await expect(owner.getByText('قيد المراجعة')).toBeVisible({ timeout: 20_000 });
  await expect.poll(async () => {
    const { data: rows } = await db().from('withdrawal_requests').select('amount, status, iban').eq('tenant_id', SHOP.tenantId);
    return (rows || []).map((r) => ({ amount: Number(r.amount), status: r.status, iban: r.iban }));
  }, { timeout: 20_000 }).toEqual([{ amount: 1000, status: 'pending', iban: 'SA0380000000608010167519' }]);
  await owner.close();
});

test('a visitor who browses first still signs up with the code', async ({ page }) => {
  await page.goto(`/?ref=${SHOP_CODE}`);
  // The landing page keeps it once it has opened (as a visitor would see it).
  await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), STORAGE_KEY)).toContain(SHOP_CODE);
  await page.goto('/terms');
  await page.goto('/login?view=register');
  expect(await page.evaluate((k) => localStorage.getItem(k), STORAGE_KEY)).toContain(SHOP_CODE);
});

test('a partner: signs up as a shop owner does, a shop from their link, credited, and its name on their page', async ({ page }) => {
  test.setTimeout(180_000);
  // The partner's sign-up: the same rule (8+, letters and digits) and the terms.
  const partnerEmail = `ref-partner-${unique()}@golden.test`;
  await page.goto('/partner/login');
  await page.getByRole('button', { name: 'إنشاء حساب جديد' }).click();
  await page.getByLabel(/^الاسم الكامل/).fill('شريك الاختبار');
  await page.getByLabel(/^البريد الإلكتروني/).fill(partnerEmail);
  await page.getByLabel(/^كلمة المرور/).fill('short1');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'إنشاء حساب', exact: true }).click();
  await expect(page.getByRole('alert'), "a password under the shop owner's rule is refused").toBeVisible();
  await page.getByLabel(/^كلمة المرور/).fill(TEST_PASSWORD);
  await page.getByRole('button', { name: 'إنشاء حساب', exact: true }).click();
  await expect(page).toHaveURL(/\/partner\/referrals/, { timeout: 30_000 });
  const partnerCode = async () => (await db().from('referral_partners').select('referral_code').eq('email', partnerEmail).maybeSingle()).data?.referral_code as string | undefined;
  await expect.poll(partnerCode, { timeout: 20_000 }).toMatch(/^P[0-9A-F]{6}$/);
  const code = (await partnerCode())!;

  // A shop signs up from the partner's link.
  const shopPage = await page.context().browser()!.newPage();
  await shopPage.goto(`/login?view=register&ref=${code}`);
  const shopEmail = `ref-pshop-${unique()}@golden.test`;
  await signUpShop(shopPage, shopEmail, 'محل الشريك');
  const newShop = await tenantByOwnerEmail(shopEmail);
  await expect.poll(async () => (await db().from('partner_referrals').select('status').eq('referred_tenant_id', newShop).maybeSingle()).data?.status,
    { timeout: 20_000 }).toBe('pending');
  await payFirstSubscription(newShop);
  await shopPage.close();

  // The partner's page: the shop's name, credited.
  await page.reload();
  await expect(page.getByText('محل الشريك')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('اشتركوا')).toBeVisible();
});
