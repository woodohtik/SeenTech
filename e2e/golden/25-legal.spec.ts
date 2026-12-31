import { expect, test } from '@playwright/test';
import { db } from './db';
import { SHOP, STAFF } from './fixtures';
import { signIn } from './helpers';
import { LEGAL_CHROME } from '../../src/legal/legalChrome';
import { LEGAL_DOCUMENTS, LEGAL_KINDS, LEGAL_PATH } from '../../src/legal/legalDocuments';
import { PRIVACY_VERSION, TERMS_VERSION } from '../../src/legal/legalVersions';
import { BUSINESS_INFO } from '../../src/constants/businessInfo';

// Golden path 25 (seen-legal-final-decisions-2026-12-07.md, phases 1 and 3): the four policies
// open from their own links in the three languages with who is behind Seen under them; the
// storage notice says what is kept and goes with «تمام»; and an owner who agreed to an older
// version of the terms is asked again on entering, and the agreement is recorded.
const NOTICE = 'نستخدم تخزيناً ضرورياً فقط لتشغيل الموقع';

test('the four policies open in the three languages, each with its headings and the business under it', async ({ page }) => {
  for (const kind of LEGAL_KINDS) {
    await page.goto(LEGAL_PATH[kind]);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(LEGAL_DOCUMENTS[kind].ar.title);
    const contents = page.getByRole('navigation', { name: LEGAL_CHROME.ar.contents });
    await expect(contents.getByRole('link')).toHaveCount(LEGAL_DOCUMENTS[kind].ar.sections.length);
    const footer = page.locator('[data-business-footer]');
    await expect(footer).toContainText(BUSINESS_INFO.legalName.ar);
    await expect(footer).toContainText(BUSINESS_INFO.unifiedNumber);
    await expect(footer).not.toContainText('غير متوفر');
    for (const other of LEGAL_KINDS) await expect(footer.locator(`a[href="${LEGAL_PATH[other]}"]`)).toHaveCount(1);
    // No placeholder is left in a published text.
    expect(await page.locator('main, article, body').first().innerText()).not.toMatch(/\[[^\]]*\]/);
  }
  for (const lang of ['en', 'ur'] as const) {
    await page.goto(`/refund?lang=${lang}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(LEGAL_DOCUMENTS.refund[lang].title);
    // A translated page says the Arabic is the text that counts, and links to it.
    await expect(page.locator('[data-legal-translation]')).toContainText(LEGAL_CHROME[lang].translation);
    await expect(page.locator('[data-legal-translation] a')).toHaveAttribute('href', /lang=ar/);
  }
});

test('the storage notice: one honest line, «تمام» puts it away, and «إعدادات الكوكيز» brings it back', async ({ browser }) => {
  // A first visit: nothing kept yet (the other paths run as a visitor who has read the notice).
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  await page.goto('/login');
  const notice = page.locator('[data-consent-banner]');
  await expect(notice).toBeVisible();
  await expect(notice).toContainText(NOTICE);
  await expect(notice.getByRole('link', { name: 'التفاصيل' })).toHaveAttribute('href', '/cookies');
  // Nothing to accept or refuse while there is no optional tool: one button.
  await expect(notice.getByRole('button')).toHaveCount(1);
  await notice.getByRole('button', { name: 'تمام' }).click();
  await expect(notice).toBeHidden();
  await page.reload();
  // The sign-in page has one line of links, not the business's details (seen-home-order-login-polish-task.md, phase 6).
  const links = page.locator('[data-policy-links]');
  await expect(links).toBeVisible();
  await expect(page.locator('[data-business-footer]')).toHaveCount(0);
  await expect(links.getByRole('link')).toHaveText(['سياسة الخصوصية', 'شروط الاستخدام']);
  await expect(page.locator('[data-consent-banner]')).toBeHidden();
  await links.getByRole('button', { name: 'إعدادات الكوكيز' }).click();
  await expect(page.locator('[data-consent-banner]')).toBeVisible();
  await context.close();

  // The site's own pages (written at build time) carry the same notice and the same footer.
  const fresh = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const site = await fresh.newPage();
  await site.goto(encodeURI('/pricing'));
  const bar = site.locator('[data-consent-banner]');
  await expect(bar).toBeVisible();
  await expect(bar).toContainText(NOTICE);
  await expect(site.locator('[data-business-footer]')).toContainText(BUSINESS_INFO.legalName.ar);
  await bar.getByRole('button', { name: 'تمام' }).click();
  await expect(bar).toBeHidden();
  await site.reload();
  await expect(site.locator('[data-consent-banner]')).toBeHidden();
  await fresh.close();
});

test('an owner who agreed to an older version is asked again on entering, and «أوافق» is recorded', async ({ page }) => {
  const owner = async () => (await db().from('users').select('id, terms_version, privacy_version, legal_accepted_at').eq('email', STAFF.owner.email).single()).data!;
  const before = await owner();
  try {
    const { error } = await db().from('users').update({ terms_version: '2026-11-23-draft', privacy_version: '2026-11-23-draft' }).eq('id', before.id);
    expect(error).toBeNull();

    await signIn(page, 'owner');
    const dialog = page.getByRole('dialog', { name: 'حدّثنا الشروط وسياسة الخصوصية' });
    await expect(dialog).toBeVisible();
    // The way out without agreeing is there: the shop's data, and the door.
    await expect(dialog.getByRole('button', { name: 'تصدير بياناتي' })).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'تسجيل الخروج' })).toBeVisible();
    await expect(dialog.getByRole('link', { name: 'سياسة الاسترجاع' })).toHaveAttribute('href', '/refund');
    // Esc does not put it away.
    await page.keyboard.press('Escape');
    await expect(dialog).toBeVisible();

    const asked = Date.now();
    await dialog.getByRole('button', { name: 'أوافق' }).click();
    await expect(dialog).toBeHidden();
    await expect.poll(async () => (await owner()).terms_version).toBe(TERMS_VERSION);
    const after = await owner();
    expect(after.privacy_version).toBe(PRIVACY_VERSION);
    expect(new Date(after.legal_accepted_at as string).getTime()).toBeGreaterThan(asked - 60_000);

    // The next entry does not ask.
    await page.reload();
    await expect(page.getByRole('navigation').first()).toBeVisible();
    await expect(page.getByRole('dialog', { name: 'حدّثنا الشروط وسياسة الخصوصية' })).toBeHidden();
  } finally {
    // The shop the other paths run on: its owner has agreed to today's texts.
    await db().from('users').update({ terms_version: TERMS_VERSION, privacy_version: PRIVACY_VERSION }).eq('id', before.id);
  }
});

test('a cashier of the same shop is not asked: the agreement is the owner\'s', async ({ page }) => {
  await signIn(page, 'cashier');
  await expect(page.getByRole('navigation').first()).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'حدّثنا الشروط وسياسة الخصوصية' })).toBeHidden();
});

// Phase 2 of the same task -----------------------------------------------------------------

test('the subscription screen: the price with its term, no tax line, and what confirming commits to', async ({ page }) => {
  await signIn(page, 'owner');
  await page.goto('/settings?tab=billing');
  const main = page.locator('main').first();
  await expect(main.getByText('/ سنة').first()).toBeVisible();
  await expect(main).not.toContainText('ضريبة القيمة المضافة');

  // The page's one main button opens the pay page (seen-subscription-page-redesign-task.md), at its own address.
  await main.locator('[data-subscription]').getByRole('button', { name: /جدّد الاشتراك/ }).or(main.getByRole('button', { name: 'اشترك الآن' })).first().click();
  await expect(page).toHaveURL(/tab=billing&pay=1/);
  // One line over the one button, for both ways to pay.
  const line = page.getByTestId('subscription-commitment');
  await expect(line).toContainText('عن سنة. الاشتراك لا يتجدد تلقائياً.');
  await page.getByRole('radio', { name: /تحويل بنكي/ }).check();
  await expect(line).toBeVisible();
  await expect(line).toContainText('بتأكيد الطلب تلتزم بدفع');
  await expect(line).toContainText('عن سنة. الاشتراك لا يتجدد تلقائياً. لك ضمان استرجاع 30 يوماً.');
  const policy = line.getByRole('link', { name: 'سياسة الاسترجاع' });
  await expect(policy).toHaveAttribute('href', '/refund');
  await expect(policy).toHaveAttribute('target', '_blank');
  // The line is above the confirm button, which is still the form's own.
  const submit = page.getByRole('button', { name: 'أرسل إثبات التحويل' });
  await expect(submit).toBeVisible();
  expect((await line.boundingBox())!.y).toBeLessThan((await submit.boundingBox())!.y);
  // The browser's back button returns to the subscription page.
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'الاشتراك والدفع' })).toBeVisible();
});

test('the assistant is locked until the owner turns it on, after the notice that names the provider', async ({ page, browser }) => {
  const before = (await db().from('assistant_settings').select('is_enabled, active_provider').eq('id', 'global').maybeSingle()).data;
  const events = () => db().from('assistant_opt_in_events').select('enabled, provider, by_uid').eq('tenant_id', SHOP.tenantId).order('id', { ascending: false });
  try {
    // A provider that looks ready (no question is sent in this path, so the key is never read).
    expect((await db().from('assistant_settings').upsert({ id: 'global', is_enabled: true, active_provider: 'openai' })).error).toBeNull();
    expect((await db().from('assistant_provider_credentials').upsert({ provider_key: 'openai', is_configured: true, api_key_encrypted: 'golden-not-a-key' })).error).toBeNull();
    await db().from('assistant_opt_in_events').delete().eq('tenant_id', SHOP.tenantId);

    // A cashier of a shop that has not turned it on: no button at all.
    const other = await browser.newContext();
    const cashier = await other.newPage();
    await signIn(cashier, 'cashier');
    // The orders list: a page the button is never hidden on (it is, on the order and quick-start pages).
    const answered = cashier.waitForResponse((r) => r.url().includes('/api/assistant-settings/status'), { timeout: 15_000 }).catch(() => null);
    await cashier.goto('/orders');
    await expect(cashier.getByRole('navigation').first()).toBeVisible();
    await answered;
    await expect(cashier.locator('#tour-ai-fab')).toHaveCount(0);
    await other.close();

    // The owner: the button opens the notice, not the assistant.
    await signIn(page, 'owner');
    await page.goto('/orders');
    await page.locator('#tour-ai-fab').click();
    const notice = page.getByRole('dialog', { name: 'المساعد الذكي' });
    await expect(notice.locator('[data-assistant-opt-in]')).toHaveText('المساعد الذكي يرسل سؤالك وما يلزم من بيانات محلك إلى OpenAI في الولايات المتحدة، خارج المملكة، للإجابة. الإجابات آلية وقد تخطئ. تقدر توقفه في أي وقت من الإعدادات.');
    await notice.getByRole('button', { name: 'ليس الآن' }).click();
    await expect(notice).toBeHidden();
    expect((await events()).data).toEqual([]);

    await page.locator('#tour-ai-fab').click();
    await notice.getByRole('button', { name: 'تفعيل' }).click();
    await expect(notice).toBeHidden();
    await expect.poll(async () => (await events()).data?.length).toBe(1);
    const owner = (await db().from('users').select('id').eq('email', STAFF.owner.email).single()).data!;
    expect((await events()).data![0]).toEqual({ enabled: true, provider: 'openai', by_uid: owner.id });

    // «تقدر توقفه في أي وقت من الإعدادات».
    await page.goto('/settings?tab=data');
    const setting = page.locator('[data-assistant-setting]');
    await expect(setting).toContainText('مفعّل لهذا المحل.');
    await setting.getByRole('button', { name: 'إيقاف المساعد' }).click();
    await expect(setting).toContainText('مقفل لهذا المحل.');
    expect((await events()).data![0].enabled).toBe(false);
  } finally {
    // The other paths run with the assistant as it was: off, with no provider.
    await db().from('assistant_opt_in_events').delete().eq('tenant_id', SHOP.tenantId);
    await db().from('assistant_provider_credentials').delete().eq('provider_key', 'openai');
    if (before) await db().from('assistant_settings').update({ is_enabled: before.is_enabled, active_provider: before.active_provider }).eq('id', 'global');
  }
});
