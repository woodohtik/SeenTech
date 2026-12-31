import crypto from 'crypto';
import type { BillingPayment, BillingPlan, BillingStore, BillingTenant } from './store.ts';

/** The database of the billing tests: apply_billing_payment's own rules are checked in supabase/tests/moyasar_payments_test.sql. */
export function memoryStore() {
  const payments = new Map<string, BillingPayment>();
  const tenants = new Map<string, BillingTenant>();
  const plans = new Map<string, BillingPlan>([
    ['basic', { id: 'basic', name: 'الأساسية', price: 999, billing_period: 'year', is_active: true }],
    ['monthly', { id: 'monthly', name: 'شهرية', price: 99, billing_period: 'month', is_active: true }],
    ['free', { id: 'free', name: 'مجانية', price: 0, billing_period: 'year', is_active: true }],
  ]);
  const receipts: Array<{ payment: string; tenant: string; amount: number }> = [];
  const notices: Array<{ tenant: string; metadata: any }> = [];
  const copy = <T>(v: T | undefined | null): T | null => (v ? structuredClone(v) : null);
  const open = (p: BillingPayment) => p.status === 'pending' || p.status === 'failed';
  const same = (p: BillingPayment, k: { tenant_id: string; purpose: string; plan_code: string | null; mode: string }) =>
    p.tenant_id === k.tenant_id && p.purpose === k.purpose && p.plan_code === k.plan_code && p.mode === k.mode;
  const store: BillingStore = {
    plan: async (id) => copy(plans.get(id)),
    annualPlans: async () => [...plans.values()].filter((p) => p.is_active && p.price > 0 && p.billing_period === 'year'),
    tenant: async (id) => copy(tenants.get(id)),
    payment: async (id) => copy(payments.get(id)),
    paymentByInvoice: async (id) => copy([...payments.values()].find((p) => p.moyasar_invoice_id === id)),
    openPayment: async (k) => copy([...payments.values()].find((p) => open(p) && same(p, k))),
    insertPayment: async (row) => {
      if ([...payments.values()].some((p) => open(p) && same(p, row))) return null;
      const p: BillingPayment = { ...row, id: crypto.randomUUID(), currency: 'SAR', moyasar_invoice_id: null, moyasar_payment_id: null, status: 'pending', invoice_url: null, created_at: new Date().toISOString(), paid_at: null, applied_at: null, note: null };
      payments.set(p.id, p);
      return copy(p);
    },
    updatePayment: async (id, from, patch) => { const p = payments.get(id); if (p && from.includes(p.status)) Object.assign(p, patch); },
    applyPayment: async (id, paid) => {
      const p = payments.get(id)!;
      if (p.applied_at) return { applied: false, reason: 'already_applied' };
      if (paid.amount !== p.amount_halalas || paid.currency !== p.currency) { p.note = 'amount_mismatch'; return { applied: false, reason: 'amount_mismatch' }; }
      const t = tenants.get(p.tenant_id)!;
      const end = new Date(Math.max(Date.now(), t.subscription_end_date ? Date.parse(t.subscription_end_date) : 0));
      end.setUTCFullYear(end.getUTCFullYear() + 1);
      Object.assign(t, { subscription_end_date: end.toISOString(), subscription_status: 'active', is_trial: false, plan_id: p.plan_code });
      Object.assign(p, { status: 'paid', applied_at: new Date().toISOString(), paid_at: new Date().toISOString(), moyasar_payment_id: paid.id });
      receipts.push({ payment: id, tenant: p.tenant_id, amount: paid.amount / 100 });
      return { applied: true, receipt_number: `SUB-${receipts.length}`, period_end: end.toISOString() };
    },
    receipt: async (id) => { const i = receipts.findIndex((r) => r.payment === id); return i < 0 ? null : { receipt_number: `SUB-${i + 1}`, period_end: tenants.get(receipts[i].tenant)!.subscription_end_date }; },
    unsettled: async (mode) => [...payments.values()].filter((p) => open(p) && p.mode === mode && p.moyasar_invoice_id).map((p) => structuredClone(p)),
    endingBefore: async (now, until) => [...tenants.values()].filter((t) => t.status === 'active' && t.subscription_status === 'active' && !t.is_trial && !t.trashed_at
      && !!t.subscription_end_date && new Date(t.subscription_end_date) > now && new Date(t.subscription_end_date) <= until).map((t) => structuredClone(t)),
    reminded: async (tenant, stage, endsAt) => notices.some((n) => n.tenant === tenant && n.metadata.stage === stage && n.metadata.ends_at === endsAt),
    remind: async (tenant, n) => { notices.push({ tenant, metadata: n.metadata }); },
  };
  const shop = (over: Partial<BillingTenant> = {}) => {
    const t: BillingTenant = { id: crypto.randomUUID(), name: 'محل', status: 'active', trashed_at: null, plan_id: 'basic', subscription_status: 'active', subscription_end_date: new Date(Date.now() + 20 * 86_400_000).toISOString(), is_trial: false, ...over };
    tenants.set(t.id, t);
    return t;
  };
  return { store, payments, tenants, plans, receipts, notices, shop };
}
