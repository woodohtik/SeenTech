import { useEffect, useRef, useState } from 'react';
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

/** The digits of a mobile being searched, without the country code or the leading zero; null when it is not a number. */
export function phoneNeedle(query: string): string | null {
  const q = query.trim();
  if (!/^\+?[\d\s-]+$/.test(q)) return null;
  return q.replace(/\D/g, '').replace(/^(?:00966|966|0)/, '') || null;
}

/** A name or company searched, cleaned of what would end a filter's value (, ( ) % * " \); null for a mobile or nothing. */
export function searchTerm(query: string): string | null {
  if (phoneNeedle(query)) return null;
  return query.replace(/[,()%*"\\]+/g, ' ').replace(/\s+/g, ' ').trim() || null;
}

/** The search as a PostgREST `or` filter; what would end a value in it (, ( ) % * " \) is taken out. */
export function searchFilter(query: string): string | null {
  const phone = phoneNeedle(query);
  if (phone) return `phone.ilike.%${phone}%`;
  const term = searchTerm(query);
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

/**
 * The server's list in one read (seen-order-speed-number-fields-task.md, phase 1): order_customer_pick
 * gives what four reads gave, in the same order. The shop is the staff member's (app_current_tenant_id).
 */
async function fromServer(query: string): Promise<PickCustomer[]> {
  const { data, error } = await supabase.rpc('order_customer_pick', { p_phone: phoneNeedle(query), p_term: searchTerm(query), p_limit: PICK_LIMIT });
  if (error) throw error;
  return orderForPick(((data || []) as any[]).map((r): PickCustomer => ({
    id: r.id, name: r.name, phone: r.phone || '', companyName: r.company_name || null, createdAt: r.created_at, lastOrderAt: r.last_order_at ?? null,
  })));
}

/** The last list with no search, per shop, for this visit: the page opens with it and reads it again behind. */
const remembered = new Map<string, PickCustomer[]>();
const reading = new Map<string, Promise<PickCustomer[]>>();

function readList(tenantId: string): Promise<PickCustomer[]> {
  const already = reading.get(tenantId);
  if (already) return already;
  const read = fromServer('').then((rows) => { if (reading.get(tenantId) === read) remembered.set(tenantId, rows); return rows; })
    .finally(() => { if (reading.get(tenantId) === read) reading.delete(tenantId); });
  reading.set(tenantId, read);
  return read;
}

/** «طلب جديد» is about to open (the pointer rests on it, or it has the focus): its list is read now. */
export async function warmPickList(tenantId: string): Promise<void> {
  if (!tenantId) return;
  await readList(tenantId).catch(() => undefined);
}

/** A customer added or an order saved: the list kept is not shown again (one shop, or all). */
export function forgetPickList(tenantId?: string): void {
  if (tenantId) { remembered.delete(tenantId); reading.delete(tenantId); } else { remembered.clear(); reading.clear(); }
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

/**
 * The page's list for what is typed (200ms after the last key); `reloadKey` reads it again.
 * With no search it opens with the last list read (or, the first time, the device's list) and
 * reads it again behind; while a search comes, the rows shown stay. `loading` is "nothing to show yet".
 */
export function useOrderCustomerPick(tenantId: string, query: string, reloadKey = 0): CustomerPickState {
  const typed = query.trim();
  const [state, setState] = useState(() => ({ rows: (!typed && remembered.get(tenantId)) || [], fetching: true, offline: false, failed: false }));
  const latest = useRef(0);
  useEffect(() => {
    if (!tenantId) return;
    let cancelled = false;
    const mine = ++latest.current;
    const live = () => !cancelled && mine === latest.current;
    const kept = !typed ? remembered.get(tenantId) : undefined;
    setState((s) => ({ ...s, rows: kept ?? s.rows, fetching: true, failed: false }));
    // The first opening of this visit: the device's list until the server answers.
    if (!typed && !kept) {
      fromDevice(tenantId, '').then((rows) => {
        if (live()) setState((s) => (s.fetching && s.rows.length === 0 ? { ...s, rows } : s));
      }).catch(() => undefined);
    }
    const timer = setTimeout(async () => {
      try {
        const rows = typed ? await fromServer(query) : await readList(tenantId);
        if (live()) setState({ rows, fetching: false, offline: false, failed: false });
      } catch {
        const rows = await fromDevice(tenantId, query).catch(() => null);
        if (live()) setState({ rows: rows || [], fetching: false, offline: !!rows, failed: !rows });
      }
    }, typed ? 200 : 0);
    return () => { cancelled = true; clearTimeout(timer); };
    // `typed` follows `query`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId, query, reloadKey]);
  return { rows: state.rows, loading: state.fetching && state.rows.length === 0, offline: state.offline, failed: state.failed };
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
