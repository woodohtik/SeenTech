/**
 * seen-admin-tenant-page-task.md: a shop's page reads the database through four functions only
 * (20270302000000_admin_tenant_page.sql). Nothing here reads a shop's tables straight: they are
 * the super admin's alone, and the page is for the four platform roles.
 */
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../../../lib/supabase/client';
import { mapTenantRow } from '../adminData';
import type { Tenant } from '../../../types';
import type { Vertical } from '../../../types/expansion';

export interface TenantRow {
  id: string;
  name: string;
  owner_email?: string | null;
  phone?: string | null;
  city?: string | null;
  address?: string | null;
  postal_code?: string | null;
  vat_number?: string | null;
  commercial_register?: string | null;
  national_address?: Record<string, string> | null;
  status?: string | null;
  plan_id?: string | null;
  subscription_status?: string | null;
  trial_started_at?: string | null;
  trial_ends_at?: string | null;
  subscription_end_date?: string | null;
  locked_at?: string | null;
  trashed_at?: string | null;
  is_trial?: boolean | null;
  is_test?: boolean | null;
  is_showcase?: boolean | null;
  vertical?: string | null;
  assistant_enabled?: boolean | null;
  is_tax_enabled?: boolean | null;
  logo_url?: string | null;
  customer_id?: string | null;
  legacy_id?: string | null;
  created_at: string;
}

export interface DayPoint { day: string; sales: number; orders: number }

export interface TenantPageData {
  role: string;
  fields: string[];
  tenant: TenantRow;
  counts: { customers: number; customers_new_7d: number; staff: number; staff_active_7d: number; branches: number };
  series: DayPoint[];
  last_activity_at: string | null;
  presence: { active_now: { name: string; last_seen: string }[]; shift_hours_30d: number | null };
  readiness: Record<string, boolean>;
  orders_by_status: { status: string; count: number }[];
  usage: { orders: number; invoices: number; whatsapp: number | null; assistant: number; stock_moves: number };
}

export interface TimelineRow {
  kind: 'shop' | 'admin' | 'money' | 'support';
  title_key: string;
  params: Record<string, unknown> | null;
  actor_name: string | null;
  actor_role: string | null;
  occurred_at: string;
}

export interface TenantNote { id: string; body: string; author_name: string | null; created_at: string }

export type SectionName = 'team' | 'subscription' | 'support';

export const tenantKeys = {
  page: (id: string) => ['admin', 'tenant', id, 'page'] as const,
  section: (id: string, s: SectionName) => ['admin', 'tenant', id, 'section', s] as const,
  timeline: (id: string, kinds: string[] | null) => ['admin', 'tenant', id, 'timeline', kinds?.join(',') ?? 'all'] as const,
  notes: (id: string) => ['admin', 'tenant', id, 'notes'] as const,
  all: (id: string) => ['admin', 'tenant', id] as const,
};

export function useTenantPage(id: string) {
  return useQuery({
    queryKey: tenantKeys.page(id),
    staleTime: 30_000,
    retry: false,
    queryFn: async (): Promise<TenantPageData | null> => {
      const { data, error } = await supabase.rpc('admin_get_tenant_page' as never, { p_tenant_id: id } as never);
      if (error) throw error;
      return (data ?? null) as TenantPageData | null;
    },
  });
}

/** A tab's own rows, read when the tab first opens. */
export function useTenantSection<T>(id: string, section: SectionName, enabled = true) {
  return useQuery({
    queryKey: tenantKeys.section(id, section),
    enabled,
    staleTime: 30_000,
    retry: false,
    queryFn: async (): Promise<T> => {
      const { data, error } = await supabase.rpc('admin_tenant_section' as never, { p_tenant_id: id, p_section: section } as never);
      if (error) throw error;
      return data as T;
    },
  });
}

export const TIMELINE_PAGE = 30;

export function useTenantTimeline(id: string, kinds: string[] | null, limit = TIMELINE_PAGE) {
  return useInfiniteQuery({
    queryKey: [...tenantKeys.timeline(id, kinds), limit],
    initialPageParam: null as string | null,
    retry: false,
    queryFn: async ({ pageParam }): Promise<TimelineRow[]> => {
      const { data, error } = await supabase.rpc('admin_tenant_timeline' as never, {
        p_tenant_id: id, p_kinds: kinds, p_before: pageParam, p_limit: limit,
      } as never);
      if (error) throw error;
      return (data ?? []) as TimelineRow[];
    },
    getNextPageParam: (last) => (last.length < limit ? undefined : last[last.length - 1].occurred_at),
  });
}

export function useTenantNotes(id: string, enabled = true) {
  return useQuery({
    queryKey: tenantKeys.notes(id),
    enabled,
    retry: false,
    queryFn: async (): Promise<TenantNote[]> => {
      const { data, error } = await supabase
        .from('saas_tenant_notes' as never)
        .select('id, body, author_name, created_at')
        .eq('tenant_id', id)
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) throw error;
      return (data ?? []) as unknown as TenantNote[];
    },
  });
}

/** One change to the shop's own fields; the database decides whether this role may make it. */
export async function saveTenantFields(tenantId: string, patch: Record<string, unknown>): Promise<TenantRow> {
  const { data, error } = await supabase.rpc('admin_update_tenant_profile' as never, { p_tenant_id: tenantId, p_patch: patch } as never);
  if (error) throw error;
  return data as unknown as TenantRow;
}

export async function addTenantNote(tenantId: string, body: string): Promise<void> {
  // author_uid/author_name are the caller's, set by the database whatever is sent.
  const { error } = await supabase.from('saas_tenant_notes' as never).insert({ tenant_id: tenantId, body } as never);
  if (error) throw error;
}

/** After a change: the page, its timeline and its sections are read again. */
export function useRefreshTenant(id: string) {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: tenantKeys.all(id) });
}

/** The last 30 days against the 30 before them, from the database's 60-day series. */
export function compareWindows(series: DayPoint[]) {
  const sum = (rows: DayPoint[], k: 'sales' | 'orders') => rows.reduce((s, r) => s + Number(r[k] || 0), 0);
  const recent = series.slice(-30);
  const before = series.slice(-60, -30);
  const change = (now: number, then: number) => (then === 0 ? null : Math.round(((now - then) / then) * 100));
  const sales = sum(recent, 'sales');
  const orders = sum(recent, 'orders');
  const salesBefore = sum(before, 'sales');
  const ordersBefore = sum(before, 'orders');
  return {
    sales, orders, salesBefore, ordersBefore,
    salesChange: change(sales, salesBefore),
    ordersChange: change(orders, ordersBefore),
    avgOrder: orders ? sales / orders : 0,
  };
}

/** The analytics page's health score, kept as it was, from the page's own numbers. */
export function healthScore(p: Pick<TenantPageData, 'presence' | 'series'>): { score: number; risk: 'low' | 'medium' | 'high' } {
  const { orders } = compareWindows(p.series);
  let score = 50;
  if (p.presence.active_now.length > 0) score += 20;
  if (orders > 10) score += 10;
  if (orders > 50) score += 10;
  if ((p.presence.shift_hours_30d ?? 0) > 4) score += 10;
  score = Math.min(score, 100);
  return { score, risk: score >= 80 ? 'low' : score >= 50 ? 'medium' : 'high' };
}

export const READINESS_ITEMS = ['profile_complete', 'has_customers', 'has_orders', 'has_shift', 'has_staff', 'has_vat', 'zatca_linked'] as const;

/** The page's row in the shape the shared subscription helpers read. */
export function toTenant(row: TenantRow): Tenant {
  return mapTenantRow(row as unknown as Record<string, unknown>);
}

/** The activities' names, for the header and the data tab. */
export function useVerticals() {
  return useQuery({
    queryKey: ['verticals', 'all'],
    staleTime: 5 * 60_000,
    retry: false,
    queryFn: async (): Promise<Vertical[]> => {
      const { data, error } = await supabase.from('verticals').select('*').order('sort');
      if (error) throw error;
      return (data ?? []) as Vertical[];
    },
  });
}
