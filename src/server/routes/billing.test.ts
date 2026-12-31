import express from 'express';
import type { AddressInfo } from 'net';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// seen-moyasar-payments-task.md, phases 3, 4 and 8: the routes, against a stand-in for Moyasar (e2e/golden/fakeMoyasar.ts).
vi.mock('../logger.ts', () => ({ logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() }, captureServerException: vi.fn() }));
vi.mock('../supabase-admin.ts', () => ({ supabaseAdmin: {} }));
const db = vi.hoisted(() => ({ current: null as any, user: null as any, opened: 0 }));
vi.mock('../billing/store.ts', () => ({ supabaseBillingStore: () => db.current.store }));
vi.mock('../middleware/authMiddleware.ts', () => ({
  authenticate: (req: any, res: any, next: any) => { if (!db.user) return res.status(401).json({}); req.user = db.user; next(); },
  authorize: (roles: string[]) => (req: any, res: any, next: any) => (roles.includes(req.user.role) ? next() : res.status(403).json({})),
  clearAuthCache: () => { db.opened++; },
}));
vi.mock('../middleware/requirePermission.ts', () => ({ requirePermission: () => (req: any, res: any, next: any) => (['owner', 'super_admin'].includes(req.user.role) ? next() : res.status(403).json({})) }));

import { registerBillingRoutes } from './billing';
import { memoryStore } from '../billing/memoryStore.testkit';
import { startFakeMoyasar } from '../../../e2e/golden/fakeMoyasar';

const SECRET = 'whsec';
let moyasar: Awaited<ReturnType<typeof startFakeMoyasar>>;
let server: ReturnType<express.Express['listen']>;
let base = '';
let s: ReturnType<typeof memoryStore>;
let shop: ReturnType<ReturnType<typeof memoryStore>['shop']>;

beforeAll(async () => {
  moyasar = await startFakeMoyasar('sk_test_x');
  const app = express();
  app.use(express.json());
  registerBillingRoutes(app);
  await new Promise<void>((r) => { server = app.listen(0, () => r()); });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => { server.close(); await moyasar.close(); vi.unstubAllEnvs(); });
beforeEach(() => {
  vi.unstubAllEnvs();
  for (const [k, v] of Object.entries({ MOYASAR_SECRET_KEY: 'sk_test_x', MOYASAR_WEBHOOK_SECRET: SECRET, MOYASAR_MODE: 'test', MOYASAR_API_URL: moyasar.base, VERCEL: '', VERCEL_ENV: '', APP_URL: '', CRON_SECRET: 'cron' })) vi.stubEnv(k, v);
  s = memoryStore();
  db.current = s;
  shop = s.shop();
  db.user = { uid: '6b000000-0000-4000-8000-0000000000a1', role: 'owner', tenantId: shop.id };
  moyasar.state.down = false;
  moyasar.state.created = 0;
});

const send = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
  const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, body: await res.json() as any };
};
const checkout = (over = {}) => send('POST', '/api/billing/checkout', { purpose: 'subscription_annual', planCode: 'basic', ...over });
const webhook = (event: unknown) => send('POST', '/api/webhooks/moyasar', event);
const invoiceOf = (id: string) => moyasar.invoices.get(s.payments.get(id)!.moyasar_invoice_id!)!;

describe('checkout', () => {
  it('takes the price from the plan, not from the browser', async () => {
    const { status, body } = await checkout({ amount: 1, amount_halalas: 100 });
    expect(status).toBe(200);
    const inv = invoiceOf(body.id);
    expect(inv).toMatchObject({ amount: 99900, currency: 'SAR', success_url: `http://localhost:3000/billing/result?ref=${body.id}`, metadata: { billing_payment_id: body.id, tenant_id: shop.id } });
    expect(body.url).toBe(inv.url);
  });

  it('pressed twice at once, or again later: one link', async () => {
    const [a, b] = await Promise.all([checkout(), checkout()]);
    const c = await checkout();
    expect(new Set([a.body.url, b.body.url, c.body.url]).size).toBe(1);
    expect(moyasar.state.created).toBe(1);
  });

  it('a changed price closes the old link', async () => {
    const first = await checkout();
    s.plans.get('basic')!.price = 1200;
    const second = await checkout();
    expect(invoiceOf(first.body.id).status).toBe('canceled');
    expect(s.payments.get(first.body.id)!.status).toBe('cancelled');
    expect(invoiceOf(second.body.id).amount).toBe(120000);
  });

  it('a monthly plan is not sold as a year; what is not built yet is refused', async () => {
    expect((await checkout({ planCode: 'monthly' })).body.reason).toBe('plan_not_annual');
    expect((await checkout({ planCode: 'free' })).body.reason).toBe('plan_not_annual');
    expect((await checkout({ purpose: 'salem_credit' })).body.reason).toBe('purpose_not_available');
  });

  it('the cashier is refused; a lifetime shop does not buy a year', async () => {
    db.user.role = 'cashier';
    expect((await checkout()).status).toBe(403);
    db.user.role = 'owner';
    s.tenants.get(shop.id)!.license_type = 'lifetime';
    expect((await checkout()).body.reason).toBe('lifetime_shop');
  });

  it('without the keys: off, and the screen is told', async () => {
    vi.stubEnv('MOYASAR_SECRET_KEY', '');
    expect((await send('GET', '/api/billing/status')).body).toEqual({ online: false, mode: null });
    expect(await checkout()).toMatchObject({ status: 503, body: { reason: 'online_payment_off' } });
  });

  it('Moyasar down: a clear answer, and the next press works', async () => {
    moyasar.state.down = true;
    expect(await checkout()).toMatchObject({ status: 502, body: { reason: 'provider_unavailable' } });
    moyasar.state.down = false;
    expect((await checkout()).status).toBe(200);
  });
});

describe('webhook', () => {
  it('a wrong secret: 401 and nothing happens', async () => {
    const { body } = await checkout();
    const inv = invoiceOf(body.id);
    moyasar.attempt(inv, 'paid');
    expect((await webhook(moyasar.event(inv, 'payment_paid', 'wrong'))).status).toBe(401);
    expect((await webhook({})).status).toBe(401);
    expect(s.receipts).toHaveLength(0);
  });

  it('the same event six times: one year, one receipt', async () => {
    const before = Date.parse(shop.subscription_end_date!);
    const { body } = await checkout();
    const inv = invoiceOf(body.id);
    moyasar.attempt(inv, 'paid');
    const event = moyasar.event(inv, 'payment_paid', SECRET);
    for (let i = 0; i < 6; i++) expect((await webhook(event)).status).toBe(200);
    expect(s.receipts).toHaveLength(1);
    const days = (Date.parse(s.tenants.get(shop.id)!.subscription_end_date!) - before) / 86_400_000;
    expect(days).toBeGreaterThan(364); expect(days).toBeLessThan(367);
    expect(db.opened).toBeGreaterThan(0);
  });

  it('an event that says paid when Moyasar does not: nothing', async () => {
    const { body } = await checkout();
    const inv = invoiceOf(body.id);
    const forged = { id: 'e', type: 'payment_paid', secret_token: SECRET, live: false, data: { id: 'p', status: 'paid', amount: 99900, currency: 'SAR', invoice_id: inv.id } };
    expect((await webhook(forged)).status).toBe(200);
    expect(s.receipts).toHaveLength(0);
  });

  it('another amount is not applied', async () => {
    const { body } = await checkout();
    const inv = invoiceOf(body.id);
    moyasar.attempt(inv, 'paid');
    inv.payments[0].amount = 100;
    await webhook(moyasar.event(inv, 'payment_paid', SECRET));
    expect(s.receipts).toHaveLength(0);
    expect(s.payments.get(body.id)!.note).toBe('amount_mismatch');
  });

  it('a live event in test mode is refused', async () => {
    const { body } = await checkout();
    const inv = invoiceOf(body.id);
    moyasar.attempt(inv, 'paid');
    expect((await webhook(moyasar.event(inv, 'payment_paid', SECRET, true))).status).toBe(400);
    expect(s.receipts).toHaveLength(0);
  });

  it('declined, then paid on the same link', async () => {
    const { body } = await checkout();
    const inv = invoiceOf(body.id);
    moyasar.attempt(inv, 'failed');
    await webhook(moyasar.event(inv, 'payment_failed', SECRET));
    expect(s.payments.get(body.id)!.status).toBe('failed');
    moyasar.attempt(inv, 'paid');
    await webhook(moyasar.event(inv, 'payment_paid', SECRET));
    expect(s.payments.get(body.id)!.status).toBe('paid');
    expect(s.receipts).toHaveLength(1);
  });

  it('Moyasar cannot be asked: 503, so that it sends the event again', async () => {
    const { body } = await checkout();
    const inv = invoiceOf(body.id);
    moyasar.attempt(inv, 'paid');
    moyasar.state.down = true;
    expect((await webhook(moyasar.event(inv, 'payment_paid', SECRET))).status).toBe(503);
  });

  it('a refund changes the link only: the year is the platform\'s decision', async () => {
    const { body } = await checkout();
    const inv = invoiceOf(body.id);
    moyasar.attempt(inv, 'paid');
    await webhook(moyasar.event(inv, 'payment_paid', SECRET));
    const end = s.tenants.get(shop.id)!.subscription_end_date;
    inv.status = 'refunded'; inv.payments[0].status = 'refunded';
    await webhook(moyasar.event(inv, 'payment_refunded', SECRET));
    expect(s.payments.get(body.id)).toMatchObject({ status: 'refunded', note: 'refunded_after_apply' });
    expect(s.tenants.get(shop.id)!.subscription_end_date).toBe(end);
  });

  // 31 December 2026, staging: the code was answered 200 and dropped, so Moyasar never sent an event.
  it('sends Moyasar its verification code back: before that it sends no events', async () => {
    const { hook } = moyasar;
    const verification = (over = {}) => ({ id: 'e', type: 'webhook_verification', secret_token: SECRET, data: { webhook_id: hook.id, verification_code: hook.code }, ...over });
    hook.verified = false;
    expect((await webhook(verification({ secret_token: 'wrong' }))).status).toBe(401);
    expect(hook.verified).toBe(false);
    // Nothing that is not an id and six digits goes into a call with our key.
    expect((await webhook(verification({ data: { webhook_id: '../invoices', verification_code: hook.code } }))).status).toBe(400);
    expect((await webhook(verification({ data: { webhook_id: hook.id, verification_code: 'x' } }))).status).toBe(400);
    // A refused code is not «ok»: the failure shows in Moyasar's list of attempts.
    expect((await webhook(verification({ data: { webhook_id: hook.id, verification_code: '000000' } }))).status).toBe(503);
    expect(hook.verified).toBe(false);
    expect((await webhook(verification())).status).toBe(200);
    expect(hook.verified).toBe(true);
  });

  it('leaves out a payment that is not ours', async () => {
    expect((await webhook({ type: 'payment_paid', live: false, secret_token: SECRET, data: { id: 'x', invoice_id: 'none' } })).body.ignored).toBe(true);
  });

  it('the invoice callback has no secret: it only asks Moyasar', async () => {
    const { body } = await checkout();
    const callback = () => send('POST', `/api/webhooks/moyasar/invoice?ref=${body.id}`, { status: 'paid', amount: 99900 });
    await callback();
    expect(s.receipts).toHaveLength(0);
    moyasar.attempt(invoiceOf(body.id), 'paid');
    await callback();
    expect(s.receipts).toHaveLength(1);
  });
});

describe('the result page and the platform', () => {
  it('the event is late: the page finds the payment itself', async () => {
    const { body } = await checkout();
    expect((await send('GET', `/api/billing/payments/${body.id}`)).body).toMatchObject({ applied: false, status: 'pending' });
    moyasar.attempt(invoiceOf(body.id), 'paid');
    expect((await send('GET', `/api/billing/payments/${body.id}`)).body).toMatchObject({ applied: true, status: 'paid', amount: 999, receiptNumber: 'SUB-1' });
  });

  it('another shop\'s payment is not found', async () => {
    const { body } = await checkout();
    db.user = { ...db.user, tenantId: s.shop().id };
    expect((await send('GET', `/api/billing/payments/${body.id}`)).status).toBe(404);
  });

  it('the renewal link: the platform\'s roles only', async () => {
    const ask = () => send('POST', '/api/admin/billing/renewal-link', { tenantId: shop.id });
    expect((await ask()).status).toBe(403);
    db.user = { uid: 'admin', role: 'billing_admin', tenantId: shop.id };
    expect((await ask()).status).toBe(403);
    db.user.tenantId = 'saas_management';
    expect((await ask()).body).toMatchObject({ amount: 999, url: expect.stringContaining('/pay/') });
  });

  it('the timer needs its secret, and is quiet without the keys', async () => {
    expect((await send('POST', '/api/cron/billing-renewals')).status).toBe(401);
    const auth = { Authorization: 'Bearer cron' };
    expect((await send('POST', '/api/cron/billing-renewals', {}, auth)).body).toMatchObject({ enabled: true, reminded: 1 });
    vi.stubEnv('MOYASAR_MODE', '');
    expect((await send('POST', '/api/cron/billing-renewals', {}, auth)).body).toEqual({ ok: true, enabled: false });
  });
});
