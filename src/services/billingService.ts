import { supabase } from '../lib/supabase/client';

/** Paying Seen online (seen-moyasar-payments-task.md): the server's /api/billing routes. No price is sent from here. */
export type BillingResult = {
  id: string; status: 'pending' | 'paid' | 'failed' | 'expired' | 'cancelled' | 'refunded'; applied: boolean; checked: boolean;
  amount: number; planName: string | null; paidAt: string | null; receiptNumber: string | null; periodEnd: string | null;
  reference: string | null; payUrl: string | null;
};
export type OnlinePaymentRow = {
  id: string; tenant_id: string; purpose: string; amount_halalas: number; status: BillingResult['status']; mode: 'test' | 'live'; source: string;
  created_at: string; paid_at: string | null; applied_at: string | null; moyasar_invoice_id: string | null; moyasar_payment_id: string | null;
  note: string | null; tenants?: { name: string | null } | null;
};

/** The server's refusal, by its name: the screen has a sentence for each (billing.online.error.*). */
export class BillingRefused extends Error {
  constructor(readonly reason: string, readonly status: number) { super(reason); this.name = 'BillingRefused'; }
}

async function call<T>(path: string, body?: unknown): Promise<T> {
  const { data: { session } } = await supabase.auth.getSession();
  const res = await fetch(path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { Authorization: `Bearer ${session?.access_token || ''}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => null) as any;
  if (!res.ok) throw new BillingRefused(typeof data?.reason === 'string' ? data.reason : 'unknown', res.status);
  return data as T;
}

/** Off on any failure: the bank transfer is always there. */
export const onlinePaymentOn = (): Promise<boolean> => call<{ online: boolean }>('/api/billing/status').then((r) => r.online === true, () => false);
export const startCheckout = (planCode: string) => call<{ id: string; url: string }>('/api/billing/checkout', { purpose: 'subscription_annual', planCode });
export const readPayment = (id: string) => call<BillingResult>(`/api/billing/payments/${encodeURIComponent(id)}`);

export const adminBillingStatus = () => call<{ ready: boolean; mode: 'test' | 'live' | null; missing: string[] }>('/api/admin/billing/status');
export const makeRenewalLink = (tenantId: string) => call<{ url: string; expiresAt: string; amount: number }>('/api/admin/billing/renewal-link', { tenantId });

const COLUMNS = 'id, tenant_id, purpose, amount_halalas, status, mode, source, created_at, paid_at, applied_at, moyasar_invoice_id, moyasar_payment_id, note, tenants(name)';
/** The links, newest first: one shop's, or every shop's (the row security lets the platform's roles read them). */
export async function listOnlinePayments(tenantId?: string): Promise<OnlinePaymentRow[]> {
  const q = supabase.from('billing_payments').select(COLUMNS).order('created_at', { ascending: false }).limit(tenantId ? 50 : 200);
  const { data, error } = await (tenantId ? q.eq('tenant_id', tenantId) : q);
  if (error) throw error;
  return (data ?? []) as unknown as OnlinePaymentRow[];
}

/** An online payment around a transfer request: approving the transfer as well would give a second year. */
export async function onlinePaymentNear(tenantId: string, requestedAt: string): Promise<{ paid_at: string; amount_halalas: number } | null> {
  const from = new Date(new Date(requestedAt).getTime() - 30 * 86_400_000).toISOString();
  const { data, error } = await supabase.from('billing_payments').select('paid_at, amount_halalas').eq('tenant_id', tenantId).eq('status', 'paid')
    .gte('paid_at', from).order('paid_at', { ascending: false }).limit(1);
  if (error) throw error;
  return (data?.[0] as { paid_at: string; amount_halalas: number } | undefined) ?? null;
}

/** The shop's newest payment link, for «ما اكتمل الدفع». Null when there is none, or it cannot be read: the page does without it. */
export async function lastOnlineAttempt(tenantId: string): Promise<{ status: BillingResult['status']; expires_at: string } | null> {
  const { data, error } = await supabase.from('billing_payments').select('status, expires_at').eq('tenant_id', tenantId).order('created_at', { ascending: false }).limit(1);
  return error ? null : ((data?.[0] as { status: BillingResult['status']; expires_at: string } | undefined) ?? null);
}
