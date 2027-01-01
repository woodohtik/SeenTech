import { expect, test } from '@playwright/test';
import { db } from './db';
import { startFakeMoyasar } from './fakeMoyasar';
import { signUpTrial, trialEmail } from './trialShop';

/**
 * seen-moyasar-payments-task.md, phase 8: a locked shop pays online and opens. Moyasar is a stand-in on this
 * machine (fakeMoyasar.ts, at the server's MOYASAR_API_URL in ci.yml). The card is declined once first, then the
 * same event comes six times: one year, one receipt.
 */
const KEY = 'sk_test_golden';
const SECRET = 'golden-webhook';

test('a locked shop pays online, and opens for one year', async ({ page }) => {
  const moyasar = await startFakeMoyasar(KEY, 4055);
  try {
    const shop = await signUpTrial(page, trialEmail('moyasar'), 'صاحب محل الدفع');
    const past = new Date(Date.now() - 5 * 86_400_000).toISOString();
    const locked = await db().from('tenants').update({ subscription_status: 'locked', trial_ends_at: past, locked_at: past }).eq('id', shop.id);
    expect(locked.error).toBeNull();

    // The lock screen is the shop's own front, shut (seen-state-screens-task.md): two presses to Moyasar's page.
    await page.goto('/orders');
    await expect(page.getByRole('heading', { level: 1, name: 'محلك مقفل لين تجدد' })).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('svg[data-scene="locked"]')).toBeVisible({ timeout: 20_000 });
    await page.locator('[data-subscription="locked"]').getByRole('button', { name: 'ادفع وافتح المحل' }).click({ timeout: 20_000 });
    await expect(page.locator('[data-pay="online"]')).toContainText('يشتغل حالياً مع التحويل البنكي', { timeout: 20_000 });
    await page.getByRole('button', { name: 'ادفع الآن' }).click();

    // Moyasar's page: declined, then paid on the same link.
    await page.getByRole('link', { name: 'fake: decline' }).click();
    await page.getByRole('link', { name: 'fake: pay' }).click();
    await expect(page).toHaveURL(/\/billing\/result\?ref=/);
    await expect(page.locator('[data-billing-result="paid"]')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole('heading', { level: 1, name: 'محلك مفتوح' })).toBeVisible();
    await expect(page.locator('svg[data-scene="paid"]')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole('button', { name: 'اطبع الفاتورة' })).toBeVisible();
    expect(moyasar.state.created).toBe(1);

    const invoice = [...moyasar.invoices.values()][0];
    const event = moyasar.event(invoice, 'payment_paid', SECRET);
    for (let i = 0; i < 6; i++) expect((await page.request.post('/api/webhooks/moyasar', { data: event })).status()).toBe(200);
    expect((await page.request.post('/api/webhooks/moyasar', { data: { ...event, secret_token: 'wrong' } })).status()).toBe(401);

    const { data: receipts } = await db().from('saas_subscription_payments').select('amount, payment_method').eq('tenant_id', shop.id);
    expect(receipts).toHaveLength(1);
    expect(receipts![0]).toMatchObject({ payment_method: 'online' });
    expect(Number(receipts![0].amount) * 100).toBe(invoice.amount);
    const { data: tenant } = await db().from('tenants').select('subscription_status, is_trial, locked_at, subscription_end_date').eq('id', shop.id).single();
    expect(tenant).toMatchObject({ subscription_status: 'active', is_trial: false, locked_at: null });
    const days = (new Date(tenant!.subscription_end_date).getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(363);
    expect(days).toBeLessThan(367);

    // In the shop again, not at the lock.
    await page.getByRole('button', { name: 'افتح المحل' }).click();
    await expect(page).not.toHaveURL(/\/billing\//);
    await expect(page.getByRole('button', { name: /تسجيل الخروج من الحساب/ })).toHaveCount(0);
  } finally {
    await moyasar.close();
  }
});
