import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase/client';
import { getCachedCustomers, getCachedOrders } from '../../lib/offline/cacheSync';

/**
 * seen-order-flow-customer-first-task.md, phase 1: the customers the page
 * «اختر العميل» offers. The newest dealings first, twenty of them (question
 * 4); a search by name or mobile brings the rest from the server. Without a
 * connection: the customers saved on this device (the till's list).
 */
export interface PickCustomer {
  id: string;
  name: string;
  phone: string;
  companyName?: string | null;
  /** Their last order: its date, null when they have none, undefined when not known (offline). */
  lastOrderAt?: string | null;
  createdAt?: string;
}

export const PICK_LIMIT = 20;
/** How many of the shop's latest orders name the customers of the first list. */
const RECENT_ORDERS = 300;

/** The digits of a mobile being searched, without the country code or the leading zero; null when it is not a number. */
export function phoneNeedle(query: string): string | null {
  const q = query.trim();
  if (!/^\+?[\d\s-]+$/.test(q)) return null;
  return q.replace(/\D/g, '').replace(/^(?:00966|966|0)/, '') || null;
}

/** The search as a PostgREST `or` filter; what would end a value in it (, ( ) % * " \) is taken out. */
export function searchFilter(query: string): string | null {
  const phone = phoneNeedle(query);
  if (phone) return `phone.ilike.%${phone}%`;
  const term = query.replace(/[,()%*"\\]+/g, ' ').replace(/\s+/g, ' ').trim();
  return term ? `name.ilike.%${term}%,company_name.ilike.%${term}%` : null;
}

export function lastOrderByCustomer(orders: readonly { customer_id: string | null; created_at: string }[]): Map<string, string> {
  const last = new Map<string, string>();
  for (const o of orders) {
    if (!o.customer_id) continue;
    const seen = last.get(o.customer_id);
    if (!seen || o.created_at > seen) last.set(o.customer_id, o.created_at);
  }
  return last;
}

/** The newest dealings first; then those with no order, the newest customer first. */
export function orderForPick(list: readonly PickCustomer[]): PickCustomer[] {
  const rank = (c: PickCustomer) => c.lastOrderAt || '';
  return [...list]
    .sort((a, b) => (rank(a) === rank(b) ? (b.createdAt || '').localeCompare(a.createdAt || '') : rank(b).localeCompare(rank(a))))
    .slice(0, PICK_LIMIT);
}

/** The saved list, searched on the device. */
export function searchCustomers(list: readonly PickCustomer[], query: string): PickCustomer[] {
  const q = query.trim();
  if (!q) return [...list];
  const phone = phoneNeedle(q);
  if (phone) return list.filter((c) => String(c.phone || '').replace(/\D/g, '').includes(phone));
  const term = q.toLocaleLowerCase();
  return list.filter((c) => `${c.name} ${c.companyName || ''}`.toLocaleLowerCase().includes(term));
}

const COLUMNS = 'id, name, phone, company_name, created_at';
const fromRow = (r: any): PickCustomer => ({ id: r.id, name: r.name, phone: r.phone || '', companyName: r.company_name || null, createdAt: r.created_at });

async function lastOrdersOf(tenantId: string, ids: string[]): Promise<Map<string, string>> {
  if (!ids.length) return new Map();
  const { data, error } = await supabase.from('orders').select('customer_id, created_at')
    .eq('tenant_id', tenantId).in('customer_id', ids).neq('status', 'cancelled')
    .order('created_at', { ascending: false }).limit(RECENT_ORDERS);
  if (error) throw error;
  return lastOrderByCustomer((data || []) as any[]);
}

async function fromServer(tenantId: string, query: string): Promise<PickCustomer[]> {
  const customers = () => supabase.from('customers').select(COLUMNS).eq('tenant_id', tenantId);
  const filter = searchFilter(query);
  if (filter) {
    const { data, error } = await customers().or(filter).order('created_at', { ascending: false }).limit(PICK_LIMIT);
    if (error) throw error;
    const rows = (data || []).map(fromRow);
    const last = await lastOrdersOf(tenantId, rows.map((r) => r.id));
    return orderForPick(rows.map((r) => ({ ...r, lastOrderAt: last.get(r.id) ?? null })));
  }
  const [recent, newest] = await Promise.all([
    supabase.from('orders').select('customer_id, created_at').eq('tenant_id', tenantId).not('customer_id', 'is', null)
      .neq('status', 'cancelled').order('created_at', { ascending: false }).limit(RECENT_ORDERS),
    customers().order('created_at', { ascending: false }).limit(PICK_LIMIT),
  ]);
  if (recent.error) throw recent.error;
  if (newest.error) throw newest.error;
  const last = lastOrderByCustomer((recent.data || []) as any[]);
  const dealt = [...last.entries()].sort((a, b) => b[1].localeCompare(a[1])).slice(0, PICK_LIMIT).map(([id]) => id);
  const rows = new Map<string, PickCustomer>((newest.data || []).map((r: any) => [r.id, fromRow(r)]));
  const missing = dealt.filter((id) => !rows.has(id));
  if (missing.length) {
    const { data, error } = await customers().in('id', missing);
    if (error) throw error;
    for (const r of data || []) rows.set((r as any).id, fromRow(r));
  }
  // A new customer whose only orders are older than the shop's latest ones: asked for by name.
  const unknown = [...rows.keys()].filter((id) => !last.has(id));
  const older = await lastOrdersOf(tenantId, unknown);
  return orderForPick([...rows.values()].map((r) => ({ ...r, lastOrderAt: last.get(r.id) ?? older.get(r.id) ?? null })));
}

async function fromDevice(tenantId: string, query: string): Promise<PickCustomer[]> {
  const [customers, orders] = await Promise.all([getCachedCustomers(tenantId), getCachedOrders(tenantId).catch(() => [])]);
  const last = lastOrderByCustomer(orders.map((o: any) => ({ customer_id: o.customerId ?? null, created_at: String(o.createdAt || '') })));
  const list = customers.map((c: any): PickCustomer => ({
    id: c.id, name: c.name, phone: c.phone || '', companyName: c.companyName || null, createdAt: c.createdAt,
    lastOrderAt: last.get(c.id),
  }));
  return orderForPick(searchCustomers(list, query));
}

export interface CustomerPickState {
  rows: PickCustomer[];
  loading: boolean;
  /** The list is the one saved on this device (no connection). */
  offline: boolean;
  failed: boolean;
}

/** The page's list for what is typed (a short wait after the last key); `reloadKey` reads it again. */
export function useOrderCustomerPick(tenantId: string, query: string, reloadKey = 0): CustomerPickState {
  const [state, setState] = useState<CustomerPickState>({ rows: [], loading: true, offline: false, failed: false });
  useEffect(() => {
    if (!tenantId) return;
    let cancelled = false;
    setState((s) => ({ ...s, loading: true }));
    const timer = setTimeout(async () => {
      try {
        const rows = await fromServer(tenantId, query);
        if (!cancelled) setState({ rows, loading: false, offline: false, failed: false });
      } catch {
        const rows = await fromDevice(tenantId, query).catch(() => null);
        if (!cancelled) setState({ rows: rows || [], loading: false, offline: !!rows, failed: !rows });
      }
    }, query.trim() ? 250 : 0);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [tenantId, query, reloadKey]);
  return state;
}

/**
 * What was typed in the search fills the new customer
 * (seen-splash-pickers-style-groups-google-signup-task.md, question 3):
 * all digits (with + or spaces) is a phone, anything else a name.
 */
export function customerQueryPrefill(query: string): { initialName?: string; initialPhone?: string } {
  const q = query.trim();
  if (!q) return {};
  return /^\+?[\d\s]+$/.test(q) ? { initialPhone: q } : { initialName: q };
}
