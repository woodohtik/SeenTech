import type { SupabaseClient } from '@supabase/supabase-js';
import type { MoyasarMode } from './config.ts';

export type BillingPurpose = 'subscription_annual' | 'lifetime_license' | 'support_annual' | 'salem_credit';
export type BillingStatus = 'pending' | 'paid' | 'failed' | 'expired' | 'cancelled' | 'refunded';
export type BillingSource = 'checkout' | 'renewal' | 'admin';
export type BillingPayment = {
  id: string; tenant_id: string; purpose: BillingPurpose; plan_code: string | null; amount_halalas: number; currency: string;
  moyasar_invoice_id: string | null; moyasar_payment_id: string | null; status: BillingStatus; mode: MoyasarMode; source: BillingSource;
  invoice_url: string | null; expires_at: string; created_at: string; paid_at: string | null; applied_at: string | null; note: string | null;
};
export type BillingPlan = { id: string; name: string; price: number; billing_period: string | null; is_active: boolean | null };
export type BillingTenant = {
  id: string; name: string | null; status: string | null; trashed_at: string | null; plan_id: string | null; subscription_status: string | null;
  subscription_end_date: string | null; is_trial: boolean | null; is_showcase?: boolean | null;
  /** From the lifetime licence, once it is merged. */
  license_type?: string | null;
};
export type NewBillingPayment = Pick<BillingPayment, 'tenant_id' | 'purpose' | 'plan_code' | 'amount_halalas' | 'mode' | 'source' | 'expires_at'> & { created_by_user_id: string | null };
export type ApplyResult = { applied: boolean; reason?: string; receipt_number?: string; period_end?: string };
export type OpenKey = Pick<BillingPayment, 'tenant_id' | 'purpose' | 'mode'> & { plan_code: string };

/** What the payment logic needs of the database; the tests give one in memory. */
export interface BillingStore {
  plan(id: string): Promise<BillingPlan | null>;
  annualPlans(): Promise<BillingPlan[]>;
  tenant(id: string): Promise<BillingTenant | null>;
  payment(id: string): Promise<BillingPayment | null>;
  paymentByInvoice(invoiceId: string): Promise<BillingPayment | null>;
  openPayment(key: OpenKey): Promise<BillingPayment | null>;
  /** null: another press made the open link first. */
  insertPayment(row: NewBillingPayment): Promise<BillingPayment | null>;
  /** Changes the row only while its status is one of `from`. */
  updatePayment(id: string, from: BillingStatus[], patch: Record<string, unknown>): Promise<void>;
  applyPayment(id: string, payment: { id: string; amount: number; currency: string; method: string | null }): Promise<ApplyResult>;
  receipt(paymentId: string): Promise<{ receipt_number: string; period_end: string | null } | null>;
  unsettled(mode: MoyasarMode, after: Date, before: Date, limit: number): Promise<BillingPayment[]>;
  endingBefore(now: Date, until: Date, limit: number): Promise<BillingTenant[]>;
  reminded(tenantId: string, stage: number, endsAt: string): Promise<boolean>;
  remind(tenantId: string, n: { title: string; message: string; metadata: Record<string, unknown> }): Promise<void>;
}

const must = <T>(r: { data: T; error: unknown }): T => { if (r.error) throw r.error; return r.data; };

export function supabaseBillingStore(sb: SupabaseClient): BillingStore {
  const payments = () => sb.from('billing_payments');
  return {
    plan: async (id) => must(await sb.from('plans').select('id, name, price, billing_period, is_active').eq('id', id).maybeSingle()) as BillingPlan | null,
    annualPlans: async () => (must(await sb.from('plans').select('id, name, price, billing_period, is_active').eq('is_active', true).eq('billing_period', 'year').gt('price', 0).order('price')) ?? []) as BillingPlan[],
    tenant: async (id) => must(await sb.from('tenants').select('*').eq('id', id).maybeSingle()) as BillingTenant | null,
    payment: async (id) => must(await payments().select('*').eq('id', id).maybeSingle()) as BillingPayment | null,
    paymentByInvoice: async (invoiceId) => must(await payments().select('*').eq('moyasar_invoice_id', invoiceId).maybeSingle()) as BillingPayment | null,
    openPayment: async (k) => must(await payments().select('*').eq('tenant_id', k.tenant_id).eq('purpose', k.purpose).eq('plan_code', k.plan_code).eq('mode', k.mode)
      .in('status', ['pending', 'failed']).maybeSingle()) as BillingPayment | null,
    insertPayment: async (row) => {
      const { data, error } = await payments().insert(row).select('*').single();
      if (error?.code === '23505') return null;
      if (error) throw error;
      return data as BillingPayment;
    },
    updatePayment: async (id, from, patch) => {
      const { error } = await payments().update({ ...patch, updated_at: new Date().toISOString() }).eq('id', id).in('status', from);
      if (error) throw error;
    },
    applyPayment: async (id, p) => must(await sb.rpc('apply_billing_payment', {
      p_id: id, p_moyasar_payment_id: p.id, p_amount_halalas: p.amount, p_currency: p.currency, p_method: p.method,
    })) as ApplyResult,
    receipt: async (paymentId) => must(await sb.from('saas_subscription_payments').select('receipt_number, period_end').eq('billing_payment_id', paymentId).maybeSingle()),
    unsettled: async (mode, after, before, limit) => (must(await payments().select('*').eq('mode', mode).in('status', ['pending', 'failed']).not('moyasar_invoice_id', 'is', null)
      .gte('created_at', after.toISOString()).lte('created_at', before.toISOString()).order('updated_at').limit(limit)) ?? []) as BillingPayment[],
    endingBefore: async (now, until, limit) => (must(await sb.from('tenants').select('*').eq('status', 'active').eq('subscription_status', 'active').eq('is_trial', false).is('trashed_at', null)
      .gt('subscription_end_date', now.toISOString()).lte('subscription_end_date', until.toISOString()).order('subscription_end_date').limit(limit)) ?? []) as BillingTenant[],
    reminded: async (tenantId, stage, endsAt) => {
      const { count, error } = await sb.from('notifications').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId)
        .contains('metadata', { kind: 'subscription_renewal', stage, ends_at: endsAt });
      if (error) throw error;
      return (count ?? 0) > 0;
    },
    remind: async (tenantId, n) => {
      const { error } = await sb.from('notifications').insert({ tenant_id: tenantId, ...n, type: 'alert', status: 'unread' });
      if (error) throw error;
    },
  };
}
