import type { MoyasarConfig } from './config.ts';
import { MoyasarError, type MoyasarApi, type MoyasarInvoice } from './moyasar.ts';
import type { ApplyResult, BillingPayment, BillingPlan, BillingPurpose, BillingSource, BillingStatus, BillingStore, BillingTenant } from './store.ts';

/**
 * A shop pays Seen (seen-moyasar-payments-task.md, phases 3 and 4). The price is the server's, and nothing is
 * given on the word of a browser or an event: settle() asks Moyasar itself, and apply_billing_payment (the
 * database) gives the year once.
 */
export type BillingDeps = {
  store: BillingStore; api: MoyasarApi; config: MoyasarConfig;
  now?: () => Date; sleep?: (ms: number) => Promise<void>;
  log?: (message: string, details: Record<string, unknown>) => void;
};

export class BillingError extends Error {
  constructor(readonly http: number, readonly reason: string) { super(reason); this.name = 'BillingError'; }
}

const MINUTE = 60_000;
const DAY = 86_400_000;
const OPEN: BillingStatus[] = ['pending', 'failed'];
/** The other three are named in the database and refused here until the lifetime licence and the credit are merged. */
export const PURPOSES_ON: readonly BillingPurpose[] = ['subscription_annual'];
const LINK_LIFE: Record<BillingSource, number> = { checkout: DAY, renewal: 7 * DAY, admin: 7 * DAY };

export const isAnnualPlan = (p: BillingPlan | null): p is BillingPlan => !!p && p.is_active !== false && Number(p.price) > 0 && p.billing_period === 'year';

/** The plan a shop renews: its own when it is a yearly paid one, else the cheapest yearly one on sale. */
export async function renewalPlan(store: BillingStore, tenant: BillingTenant): Promise<BillingPlan | null> {
  const own = tenant.plan_id ? await store.plan(tenant.plan_id) : null;
  return isAnnualPlan(own) ? own : (await store.annualPlans())[0] ?? null;
}

const resultUrl = (origin: string, id: string) => `${origin}/billing/result?ref=${id}`;

export async function createLink(deps: BillingDeps, input: {
  tenantId: string; purpose: BillingPurpose; planCode: string; userId: string | null; source: BillingSource;
}): Promise<{ id: string; url: string; expiresAt: string; reused: boolean }> {
  const { store, api, config } = deps;
  const now = deps.now ?? (() => new Date());
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  if (!PURPOSES_ON.includes(input.purpose)) throw new BillingError(400, 'purpose_not_available');
  const plan = await store.plan(input.planCode);
  // A monthly plan is never sold as a year.
  if (!isAnnualPlan(plan)) throw new BillingError(400, 'plan_not_annual');
  const tenant = await store.tenant(input.tenantId);
  if (!tenant || tenant.trashed_at || tenant.status === 'inactive') throw new BillingError(403, 'shop_closed');
  if (tenant.license_type === 'lifetime') throw new BillingError(409, 'lifetime_shop');

  const amount = Math.round(Number(plan.price) * 100);
  const key = { tenant_id: tenant.id, purpose: input.purpose, plan_code: plan.id, mode: config.mode };
  for (let attempt = 0; attempt < 6; attempt++) {
    const open = await store.openPayment(key);
    if (open) {
      if (!open.moyasar_invoice_id || !open.invoice_url) {
        // Another press is asking Moyasar for it right now; one that stopped half way is let go after a minute.
        if (now().getTime() - new Date(open.created_at).getTime() > MINUTE) await store.updatePayment(open.id, OPEN, { status: 'cancelled', note: 'link_not_made' });
        else await sleep(800);
        continue;
      }
      // It may have been paid a moment ago. When Moyasar does not answer, the same link is still the right one.
      const settled = await settle(deps, open).catch(() => null);
      if (settled?.status === 'paid') return { id: open.id, url: resultUrl(config.origin, open.id), expiresAt: open.expires_at, reused: true };
      if (settled && !OPEN.includes(settled.status)) continue;
      if (open.amount_halalas === amount && new Date(open.expires_at).getTime() > now().getTime() + 10 * MINUTE) {
        return { id: open.id, url: open.invoice_url, expiresAt: open.expires_at, reused: true };
      }
      // The price changed, or it is about to end: closed at Moyasar first, so that two links are not open together.
      await api.cancelInvoice(open.moyasar_invoice_id).catch((err) => deps.log?.('could not cancel an old invoice', { id: open.id, type: err instanceof MoyasarError ? err.type : 'network' }));
      await store.updatePayment(open.id, OPEN, { status: 'cancelled' });
      continue;
    }
    const expiresAt = new Date(now().getTime() + LINK_LIFE[input.source]).toISOString();
    const row = await store.insertPayment({ ...key, amount_halalas: amount, source: input.source, expires_at: expiresAt, created_by_user_id: input.userId });
    if (!row) continue;
    try {
      const invoice = await api.createInvoice({
        amount, currency: 'SAR', description: `اشتراك سين السنوي — ${tenant.name || 'محل'}`,
        callback_url: `${config.origin}/api/webhooks/moyasar/invoice?ref=${row.id}`,
        success_url: resultUrl(config.origin, row.id),
        back_url: `${config.origin}/settings?tab=billing`,
        expired_at: expiresAt,
        metadata: { billing_payment_id: row.id, tenant_id: tenant.id, purpose: input.purpose },
      });
      await store.updatePayment(row.id, OPEN, { moyasar_invoice_id: invoice.id, invoice_url: invoice.url });
      return { id: row.id, url: invoice.url, expiresAt, reused: false };
    } catch (err) {
      await store.updatePayment(row.id, OPEN, { status: 'cancelled', note: 'link_not_made' });
      throw err;
    }
  }
  throw new BillingError(409, 'link_being_made');
}

/** What is kept of an event: no card number, no name. */
export function shortEvent(event: any): Record<string, unknown> | null {
  if (!event || typeof event !== 'object') return null;
  const text = (v: unknown) => (typeof v === 'string' ? v.slice(0, 80) : null);
  return { id: text(event.id), type: text(event.type), created_at: text(event.created_at), live: event.live === true, payment_id: text(event.data?.id), payment_status: text(event.data?.status), source: text(event.data?.source?.type) };
}

export type Settled = { status: BillingStatus; applied?: ApplyResult };

/** Asks Moyasar how a link stands and writes it down. Throws when Moyasar or the database does not answer. */
export async function settle(deps: BillingDeps, row: BillingPayment, event: Record<string, unknown> | null = null): Promise<Settled> {
  const { store, api, config } = deps;
  if (!row.moyasar_invoice_id || row.mode !== config.mode) return { status: row.status };
  const invoice: MoyasarInvoice = await api.fetchInvoice(row.moyasar_invoice_id);
  const kept = event ? { raw_last_event: event } : {};
  const ALL: BillingStatus[] = ['pending', 'failed', 'expired', 'cancelled', 'paid'];
  if (invoice.id !== row.moyasar_invoice_id || invoice.metadata?.billing_payment_id !== row.id) {
    deps.log?.('an invoice that is not this link\'s', { id: row.id });
    await store.updatePayment(row.id, ALL, { note: 'invoice_mismatch', ...kept });
    return { status: row.status };
  }
  const payments = invoice.payments ?? [];
  const refunded = invoice.status === 'refunded' || invoice.status === 'voided';
  if (refunded) {
    // The year stays: whether to take it back is the platform's decision.
    await store.updatePayment(row.id, ALL, { status: 'refunded', note: row.applied_at ? 'refunded_after_apply' : 'refunded_before_apply', ...kept });
    return { status: 'refunded' };
  }
  if (invoice.status === 'paid') {
    const paid = payments.find((p) => p.status === 'paid' || p.status === 'captured');
    if (!paid) {
      // A payment given back while the invoice still says paid.
      if (payments.some((p) => p.status === 'refunded' || p.status === 'voided')) {
        await store.updatePayment(row.id, ALL, { status: 'refunded', note: row.applied_at ? 'refunded_after_apply' : 'refunded_before_apply', ...kept });
        return { status: 'refunded' };
      }
      deps.log?.('a paid invoice without a paid payment', { id: row.id });
      await store.updatePayment(row.id, ALL, { note: 'no_paid_payment', ...kept });
      return { status: row.status };
    }
    if (event) await store.updatePayment(row.id, ALL, kept);
    if ((paid.refunded ?? 0) > 0) await store.updatePayment(row.id, ALL, { note: 'partly_refunded' });
    if (row.applied_at) return { status: 'paid', applied: { applied: false, reason: 'already_applied' } };
    // The invoice's own amount too: both must be the link's.
    const amount = invoice.amount === row.amount_halalas ? paid.amount : invoice.amount;
    const applied = await store.applyPayment(row.id, { id: paid.id, amount, currency: paid.currency, method: paid.source?.company || paid.source?.type || null });
    if (!applied.applied && applied.reason !== 'already_applied') deps.log?.('money arrived and was not applied', { id: row.id, reason: applied.reason });
    const held = applied.reason === 'amount_mismatch' || applied.reason === 'payment_already_used' || applied.reason === 'refunded';
    return { status: held ? row.status : 'paid', applied };
  }
  // Not paid. An attempt that failed leaves the link open: the customer tries again on the same page.
  const next: BillingStatus | null = invoice.status === 'expired' ? 'expired' : invoice.status === 'canceled' ? 'cancelled'
    : invoice.status === 'failed' || payments.some((p) => p.status === 'failed') ? 'failed' : null;
  if (next && next !== row.status && OPEN.includes(row.status)) {
    await store.updatePayment(row.id, OPEN, { status: next, ...kept });
    return { status: next };
  }
  if (event) await store.updatePayment(row.id, ALL, kept);
  return { status: row.status };
}
