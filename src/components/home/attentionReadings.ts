import { useQuery } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase/client';
import { readTenantRow } from '../../lib/tenantRow';
import { resolveTailoringTax } from '../../utils/tailoringOrder';
import { nextVatReturn, type VatReturnDue } from '../../utils/vatReturnDeadline';
import { riyadhDate } from './moneyReadings';

/**
 * «يحتاج انتباهك» and «حسب الموظف» (seen-reports-by-role-study.md, phase 6a,
 * ف8): counted in the database (public.report_attention) for a period and a
 * branch; the limits (10 riyals, 20%) are its own.
 */
export interface RawAttention {
  from: string; to: string;
  cash: {
    limit: number;
    flagged: Array<{ shift_id: string; staff_id: string; staff_name: string; day: string; difference: number }>;
    // short/over: the shortages' and overages' sums apart (seen-readings-design-task.md, Q1); total cancels them, kept for old callers.
    by_cashier: Array<{ staff_id: string; staff_name: string; shifts: number; total: number; short: number; over: number; flagged: number }>;
  };
  discounts: {
    limit_pct: number;
    big: Array<{ order_id: string; order_number: number; staff_id: string | null; staff_name: string | null; discount: number; pct: number }>;
    by_staff: Array<{ staff_id: string | null; staff_name: string | null; orders: number; manual: number; offers: number; pct: number | null }>;
  };
  returns: { count: number; total: number };
  alterations: Array<{ order_id: string; order_number: number; tailor_id: string | null; tailor_name: string | null; reason: string | null }>;
  tailors_ready: Array<{ tailor_id: string; tailor_name: string | null; orders: number }>;
}

export type AttentionItem =
  | { kind: 'vat'; key: string; due: VatReturnDue }
  | { kind: 'cash'; key: string; staffName: string; day: string; difference: number }
  | { kind: 'discount'; key: string; orderNumber: number; staffName: string | null; discount: number; pct: number }
  | { kind: 'returns'; key: string; count: number; total: number }
  | { kind: 'alteration'; key: string; orderNumber: number; tailorName: string | null; reason: string | null };

/** The days before the return's deadline from which it is on the list (section 3.3). */
export const VAT_REMINDER_DAYS = 10;

/** What needs the owner's eye, most pressing first: the tax return, cash, discounts, returns, alterations. */
export function attentionItems(raw: RawAttention, vat: { due: VatReturnDue; enabled: boolean } | null): AttentionItem[] {
  const items: AttentionItem[] = [];
  if (vat?.enabled && vat.due.daysLeft <= VAT_REMINDER_DAYS) items.push({ kind: 'vat', key: 'vat', due: vat.due });
  for (const s of raw.cash.flagged) items.push({ kind: 'cash', key: `cash-${s.shift_id}`, staffName: s.staff_name, day: s.day, difference: Number(s.difference) });
  for (const d of raw.discounts.big) {
    items.push({ kind: 'discount', key: `discount-${d.order_id}`, orderNumber: d.order_number, staffName: d.staff_name, discount: Number(d.discount), pct: Number(d.pct) });
  }
  if (raw.returns.count > 0) items.push({ kind: 'returns', key: 'returns', count: raw.returns.count, total: Number(raw.returns.total) });
  for (const a of raw.alterations) items.push({ kind: 'alteration', key: `alteration-${a.order_id}`, orderNumber: a.order_number, tailorName: a.tailor_name, reason: a.reason });
  return items;
}

export async function loadAttention(from: string, to: string, branchId?: string | null): Promise<RawAttention> {
  const { data, error } = await supabase.rpc('report_attention' as never, { p_from: from, p_to: to, p_branch_id: branchId ?? null } as never);
  if (error) throw error;
  return data as unknown as RawAttention;
}

/** The owner's list for today (Riyadh), with the tax return when it is near. */
export async function loadOwnerAttention(tenantId: string, branchId: string | null, now = new Date()) {
  const day = riyadhDate(now);
  const [raw, tenant] = await Promise.all([loadAttention(day, day, branchId), readTenantRow(tenantId)]);
  return attentionItems(raw, { due: nextVatReturn(now), enabled: resolveTailoringTax(tenant.data).enabled });
}

export function useOwnerAttention(tenantId: string | undefined, branchId: string | null) {
  return useQuery({
    queryKey: ['home_attention', tenantId, branchId],
    enabled: !!tenantId,
    staleTime: 60_000,
    queryFn: () => loadOwnerAttention(tenantId!, branchId),
  });
}

export function usePeriodAttention(from: string, to: string, enabled = true) {
  return useQuery({ queryKey: ['report_attention', from, to], enabled, staleTime: 60_000, queryFn: () => loadAttention(from, to) });
}
