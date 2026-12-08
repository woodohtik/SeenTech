import { expect, test } from '@playwright/test';
import { db } from './db';
import { STAFF } from './fixtures';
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
  await expect(page.locator('[data-business-footer]')).toBeVisible();
  await expect(page.locator('[data-consent-banner]')).toBeHidden();
  await page.locator('[data-business-footer]').getByRole('button', { name: 'إعدادات الكوكيز' }).click();
  await expect(page.locator('[data-consent-banner]')).toBeVisible();
  await context.close();

  // The site's own pages (written at build time) carry the same notice and the same footer.
  const fresh = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const site = await fresh.newPage();
  await site.goto(encodeURI('/الأسعار'));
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
