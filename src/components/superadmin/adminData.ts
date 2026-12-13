import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase/client';
import { parseRevenueReport, type RevenueReport } from '../../lib/saasRevenue';
import type { Plan, Tenant } from '../../types';

/**
 * The platform screens' shared data (seen-superadmin-audit-2026-12-10-task.md,
 * phases 1 and 4): plans, shops and the revenue report, each read once and
 * shared between the dashboard, «إدارة المشتركين» and «التراخيص» (they used
 * to read every table again on every screen).
 */

export interface AdminPlan extends Plan {
  billingPeriod: 'month' | 'year';
  isActive: boolean;
  /** The plans row as read, for the plan form (PlanFormModal edits its columns). */
  raw?: Record<string, unknown>;
}

type Row = Record<string, unknown>;

export function mapPlanRow(d: Row): AdminPlan {
  return {
    id: String(d.id),
    name: String(d.name ?? ''),
    price: Number(d.price) || 0,
    features: Array.isArray(d.features) ? (d.features as string[]) : [],
    maxStaff: Number(d.max_staff ?? d.maxStaff) || 0,
    maxOrders: Number(d.max_orders ?? d.maxOrders) || 0,
    billingPeriod: d.billing_period === 'month' ? 'month' : 'year',
    isActive: d.is_active !== false,
    raw: d,
  };
}

/** A tenants row as the platform screens read it. */
export function mapTenantRow(d: Row): Tenant {
  return {
    ...d,
    customerId: d.customer_id,
    ownerEmail: d.owner_email ?? '',
    vatNumber: d.vat_number,
    inventoryStrategy: d.inventory_strategy,
    createdAt: d.created_at,
    planId: d.plan_id,
    commercialRegister: d.commercial_register,
    assistantEnabled: d.assistant_enabled !== false,
    trashedAt: d.trashed_at,
    trashedBy: d.trashed_by,
    isTest: d.is_test === true,
  } as unknown as Tenant;
}

export const ADMIN_KEYS = {
  plans: ['admin', 'plans'] as const,
  tenants: ['admin', 'tenants'] as const,
  revenue: ['admin', 'revenue-report'] as const,
};

const STALE = 60_000;

/** «محلات مستحقة الحذف», read once for the bell and the licenses page (phase 4). Refused for all but the super admin. */
export const dueDeletionQuery = {
  queryKey: ['admin', 'due-deletion'] as const,
  staleTime: STALE,
  retry: false,
  queryFn: async (): Promise<Row[]> => {
    const { data, error } = await supabase.rpc('admin_shops_due_deletion');
    if (error) throw error;
    return (data ?? []) as Row[];
  },
};

export function useAdminPlans(enabled = true) {
  return useQuery({
    queryKey: ADMIN_KEYS.plans,
    enabled,
    staleTime: STALE,
    queryFn: async (): Promise<AdminPlan[]> => {
      const { data, error } = await supabase.from('plans').select('*').order('price');
      if (error) throw error;
      return (data ?? []).map(mapPlanRow);
    },
  });
}

export function useAdminTenants(enabled = true) {
  return useQuery({
    queryKey: ADMIN_KEYS.tenants,
    enabled,
    staleTime: STALE,
    queryFn: async (): Promise<Tenant[]> => {
      const { data, error } = await supabase.from('tenants').select('*');
      if (error) throw error;
      return (data ?? []).map(mapTenantRow);
    },
  });
}

export function useRevenueReport() {
  return useQuery({
    queryKey: ADMIN_KEYS.revenue,
    staleTime: STALE,
    queryFn: async (): Promise<RevenueReport> => {
      const { data, error } = await supabase.rpc('get_saas_revenue_report');
      if (error) throw error;
      return parseRevenueReport(data);
    },
  });
}

/** After a change to a shop's plan: the shops and the figures are read again. */
export function useRefreshAdminData() {
  const qc = useQueryClient();
  return () => Promise.all([
    qc.invalidateQueries({ queryKey: ADMIN_KEYS.tenants }),
    qc.invalidateQueries({ queryKey: ADMIN_KEYS.revenue }),
  ]);
}
