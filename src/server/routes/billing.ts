import type express from 'express';
import crypto from 'crypto';
import { authenticate, authorize, clearAuthCache, type AuthRequest } from '../middleware/authMiddleware.ts';
import { requirePermission } from '../middleware/requirePermission.ts';
import { asyncHandler } from '../http';
import { captureServerException, logger } from '../logger.ts';
import { cronAuthorized } from './leadsSync';
import { moyasarStatus } from '../billing/config.ts';
import { moyasarApi } from '../billing/moyasar.ts';
import { BillingError, createLink, renewalPlan, settle, shortEvent, type BillingDeps } from '../billing/payments.ts';
import { runRenewals } from '../billing/renewals.ts';
import { supabaseBillingStore, type BillingPayment } from '../billing/store.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID.test(v);

/** Null while Moyasar's keys are not set: every route then says that online payment is off. */
async function billingDeps(): Promise<BillingDeps | null> {
  const status = moyasarStatus();
  if (!status.ready) return null;
  const { supabaseAdmin } = await import('../supabase-admin.ts');
  return {
    store: supabaseBillingStore(supabaseAdmin), api: moyasarApi(status.config), config: status.config,
    log: (message, details) => {
      logger.error(details, `[billing] ${message}`);
      captureServerException(new Error(`[billing] ${message}`), details);
    },
  };
}

const off = (res: express.Response) => res.status(503).json({ error: 'online_payment_off', reason: 'online_payment_off' });

function refused(res: express.Response, err: unknown): express.Response {
  if (err instanceof BillingError) return res.status(err.http).json({ error: err.reason, reason: err.reason });
  // Moyasar's answer has no secret in it, but the shop needs a sentence, not a code.
  logger.error({ err }, '[billing] a payment link was not made');
  captureServerException(err, { context: 'billing link' });
  return res.status(502).json({ error: 'provider_unavailable', reason: 'provider_unavailable' });
}

/** After a payment: a shop that was locked is let in by this copy of the server at once. */
async function settleAndOpen(deps: BillingDeps, row: BillingPayment, event: Record<string, unknown> | null = null) {
  const settled = await settle(deps, row, event);
  if (settled.applied?.applied) clearAuthCache();
  return settled;
}

const sameSecret = (given: unknown, expected: string): boolean => {
  const digest = (v: string) => crypto.createHash('sha256').update(v).digest();
  return typeof given === 'string' && given.length > 0 && crypto.timingSafeEqual(digest(given), digest(expected));
};

/** seen-moyasar-payments-task.md. Registered inside registerTenantRoutes (server.ts is at its cap). */
export function registerBillingRoutes(app: express.Express) {
  // authenticate lets a locked shop reach /api/billing/* (tenantAccess.ts): it must be able to pay.
  app.get('/api/billing/status', authenticate, requirePermission('settings.billing'), (_req, res) => {
    const status = moyasarStatus();
    res.json({ online: status.ready, mode: status.ready ? status.config.mode : null });
  });

  app.post('/api/billing/checkout', authenticate, requirePermission('settings.billing'), asyncHandler(async (req: AuthRequest, res) => {
    const tenantId = req.user?.tenantId;
    if (!isUuid(tenantId)) return res.status(400).json({ error: 'no_shop', reason: 'no_shop' });
    const deps = await billingDeps();
    if (!deps) return off(res);
    try {
      // The purpose and the plan's code only: an amount sent here is not read.
      const link = await createLink(deps, {
        tenantId, purpose: req.body?.purpose, planCode: String(req.body?.planCode ?? ''), userId: isUuid(req.user?.uid) ? req.user!.uid : null, source: 'checkout',
      });
      return res.json({ id: link.id, url: link.url });
    } catch (err) { return refused(res, err); }
  }));

  app.get('/api/billing/payments/:id', authenticate, requirePermission('settings.billing'), asyncHandler(async (req: AuthRequest, res) => {
    const { supabaseAdmin } = await import('../supabase-admin.ts');
    const store = supabaseBillingStore(supabaseAdmin);
    let row = isUuid(req.params.id) ? await store.payment(req.params.id) : null;
    if (!row || row.tenant_id !== req.user?.tenantId) return res.status(404).json({ error: 'not_found', reason: 'not_found' });
    let checked = true;
    if (!row.applied_at && row.status !== 'refunded') {
      const deps = await billingDeps();
      // Moyasar did not answer: the page says «نتأكد» and asks again.
      checked = !!deps && await settleAndOpen(deps, row).then(() => true, (err) => { logger.warn({ err, id: row!.id }, '[billing] could not check a payment'); return false; });
      row = (await store.payment(row.id)) ?? row;
    }
    const [receipt, plan] = await Promise.all([
      row.applied_at ? store.receipt(row.id) : null,
      row.plan_code ? store.plan(row.plan_code) : null,
    ]);
    return res.json({
      id: row.id, status: row.status, applied: !!row.applied_at, checked, purpose: row.purpose, amount: row.amount_halalas / 100,
      planName: plan?.name ?? null, paidAt: row.paid_at, receiptNumber: receipt?.receipt_number ?? null, periodEnd: receipt?.period_end ?? null,
      reference: row.moyasar_payment_id,
      payUrl: (row.status === 'pending' || row.status === 'failed') && new Date(row.expires_at) > new Date() ? row.invoice_url : null,
    });
  }));

  app.post('/api/webhooks/moyasar', asyncHandler(async (req, res) => {
    const status = moyasarStatus();
    if (!status.ready) return off(res);
    const event = req.body;
    if (!sameSecret(event?.secret_token, status.config.webhookSecret)) return res.status(401).json({ error: 'unauthorized' });
    if (event.type === 'webhook_verification') {
      const { webhook_id: hookId, verification_code: code } = event.data ?? {};
      if (!isUuid(hookId) || typeof code !== 'string' || !/^\d{6}$/.test(code)) return res.status(400).json({ error: 'bad_verification' });
      try {
        await (await billingDeps())!.api.verifyWebhook(hookId, code);
      } catch (err) {
        // Moyasar sends the code once: «Resend code» in its dashboard asks for another.
        logger.error({ err }, '[billing] the webhook was not verified');
        captureServerException(err, { context: 'moyasar webhook verification' });
        return res.status(503).json({ error: 'not_verified' });
      }
      logger.info({ hookId }, '[billing] the webhook is verified');
      return res.json({ ok: true });
    }
    if (event.live !== (status.config.mode === 'live')) {
      logger.warn({ type: event.type, live: event.live }, '[billing] an event of the other mode was refused');
      return res.status(400).json({ error: 'wrong_mode' });
    }
    if (!['payment_paid', 'payment_failed', 'payment_refunded', 'payment_voided', 'payment_captured'].includes(event.type)) return res.json({ ok: true, ignored: true });
    const deps = (await billingDeps())!;
    const invoiceId = event.data?.invoice_id;
    const ref = event.data?.metadata?.billing_payment_id;
    const row = (typeof invoiceId === 'string' && invoiceId ? await deps.store.paymentByInvoice(invoiceId) : null) ?? (isUuid(ref) ? await deps.store.payment(ref) : null);
    // Not one of Seen's links (a payment made in Moyasar's own dashboard).
    if (!row) return res.json({ ok: true, ignored: true });
    try {
      await settleAndOpen(deps, row, shortEvent(event));
    } catch (err) {
      // Not written down: a 503 makes Moyasar send it again.
      logger.error({ err, id: row.id }, '[billing] an event could not be checked');
      captureServerException(err, { context: 'moyasar webhook' });
      return res.status(503).json({ error: 'try_again' });
    }
    return res.json({ ok: true });
  }));

  // The invoice's own callback has no secret, so nothing in it is read: it only starts the same check.
  app.post('/api/webhooks/moyasar/invoice', asyncHandler(async (req, res) => {
    const deps = await billingDeps();
    if (!deps) return off(res);
    const row = isUuid(req.query.ref) ? await deps.store.payment(req.query.ref) : null;
    if (!row || row.applied_at) return res.json({ ok: true });
    try {
      await settleAndOpen(deps, row);
    } catch (err) {
      logger.error({ err, id: row.id }, '[billing] an invoice callback could not be checked');
      return res.status(503).json({ error: 'try_again' });
    }
    return res.json({ ok: true });
  }));

  app.all('/api/cron/billing-renewals', asyncHandler(async (req, res) => {
    if (!cronAuthorized(req.headers.authorization)) return res.status(401).json({ error: 'Unauthorized' });
    const deps = await billingDeps();
    if (!deps) return res.json({ ok: true, enabled: false });
    const counts = await runRenewals(deps);
    logger.info(counts, '[cron/billing-renewals]');
    return res.json({ ok: true, enabled: true, ...counts });
  }));

  app.get('/api/admin/billing/status', authenticate, authorize(['super_admin', 'billing_admin']), (_req, res) => {
    const status = moyasarStatus();
    res.json(status.ready ? { ready: true, mode: status.config.mode, missing: [] } : status);
  });

  app.post('/api/admin/billing/renewal-link', authenticate, authorize(['super_admin', 'billing_admin']), asyncHandler(async (req: AuthRequest, res) => {
    // authorize() reads the role only; the platform's roles are the ones with no shop.
    if (req.user?.tenantId !== 'saas_management') return res.status(403).json({ error: 'forbidden' });
    const tenantId = req.body?.tenantId;
    if (!isUuid(tenantId)) return res.status(400).json({ error: 'no_shop', reason: 'no_shop' });
    const deps = await billingDeps();
    if (!deps) return off(res);
    try {
      const tenant = await deps.store.tenant(tenantId);
      const plan = tenant && await renewalPlan(deps.store, tenant);
      if (!tenant || !plan) throw new BillingError(400, 'plan_not_annual');
      const link = await createLink(deps, { tenantId, purpose: 'subscription_annual', planCode: plan.id, userId: isUuid(req.user?.uid) ? req.user!.uid : null, source: 'admin' });
      return res.json({ id: link.id, url: link.url, expiresAt: link.expiresAt, amount: Number(plan.price) });
    } catch (err) { return refused(res, err); }
  }));
}
