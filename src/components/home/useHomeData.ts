import { useQuery } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase/client';
import type { HomeOrder } from '../../utils/homeReadings';
import { appointmentDayRange } from '../dashboard/UpcomingAppointments';

/**
 * The data behind the home pages (seen-reports-by-role-study.md, phase 3).
 * Read under the caller's own policies -- a locked branch manager gets their
 * branch's rows (phase 2) -- and counted by utils/homeReadings.
 */

const PAGE = 1000;
async function readAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw error;
    out.push(...(data || []));
    if (!data || data.length < PAGE) return out;
  }
}

export interface OpenOrders {
  orders: HomeOrder[];
  /** When each ready order reached «جاهز» (its latest such history row). */
  readySince: Map<string, string>;
  tailorNames: Map<string, string>;
}

export async function loadOpenOrders(tenantId: string): Promise<OpenOrders> {
  const [rows, staff] = await Promise.all([
    readAll<any>((a, b) => supabase.from('orders')
      .select('id, order_number, customer_name, delivery_date, status, status_key, remaining_amount, total_amount, assigned_tailor_id, tracking_token, customers(phone)')
      .eq('tenant_id', tenantId).not('status', 'in', '(delivered,cancelled)').order('id').range(a, b)),
    supabase.from('staff').select('id, name').eq('tenant_id', tenantId),
  ]);
  const orders: HomeOrder[] = rows.map((r) => ({
    id: r.id, status: r.status, status_key: r.status_key, deliveryDate: r.delivery_date,
    remainingAmount: Number(r.remaining_amount) || 0, totalAmount: Number(r.total_amount) || 0,
    assignedTailorId: r.assigned_tailor_id, orderNumber: r.order_number, customerName: r.customer_name,
    customerPhone: r.customers?.phone ?? null, trackingToken: r.tracking_token,
  }));
  const readyIds = rows.filter((r) => r.status === 'ready').map((r) => r.id as string);
  const readySince = new Map<string, string>();
  for (let i = 0; i < readyIds.length; i += 200) {
    const { data, error } = await supabase.from('order_history').select('order_id, updated_at')
      .eq('status', 'ready').in('order_id', readyIds.slice(i, i + 200));
    if (error) throw error;
    for (const h of data || []) {
      const prev = readySince.get(h.order_id);
      if (!prev || h.updated_at > prev) readySince.set(h.order_id, h.updated_at);
    }
  }
  const tailorNames = new Map<string, string>(((staff.data || []) as Array<{ id: string; name: string }>).map((s) => [s.id, s.name]));
  return { orders, readySince, tailorNames };
}

export function useOpenOrders(tenantId: string) {
  return useQuery({ queryKey: ['home_open_orders', tenantId], enabled: !!tenantId, staleTime: 30_000, queryFn: () => loadOpenOrders(tenantId) });
}

export interface TodayMoney {
  /** Sales booked today less today's returns. */
  netSales: number;
  /** Money in today, by method. */
  collected: Record<string, number>;
}

export async function loadTodayMoney(tenantId: string, now = new Date()): Promise<TodayMoney> {
  const { from, to } = appointmentDayRange(now);
  return loadMoney(tenantId, from, to);
}

/** Net sales and money in by method over [from, to) -- the day, or the accountant's month. */
export async function loadMoney(tenantId: string, from: string, to: string): Promise<TodayMoney> {
  const [orders, returns, payments] = await Promise.all([
    readAll<any>((a, b) => supabase.from('orders').select('total_amount').eq('tenant_id', tenantId)
      .neq('status', 'cancelled').gte('order_date', from).lt('order_date', to).order('id').range(a, b)),
    readAll<any>((a, b) => supabase.from('sales_returns').select('total_amount').eq('tenant_id', tenantId)
      .gte('returned_at', from).lt('returned_at', to).order('id').range(a, b)),
    readAll<any>((a, b) => supabase.from('payments').select('amount, method').eq('tenant_id', tenantId)
      .gte('received_at', from).lt('received_at', to).order('id').range(a, b)),
  ]);
  const sum = (xs: any[], f: string) => xs.reduce((s, x) => s + (Number(x[f]) || 0), 0);
  const collected: Record<string, number> = {};
  for (const p of payments) collected[p.method || 'unknown'] = (collected[p.method || 'unknown'] || 0) + (Number(p.amount) || 0);
  return { netSales: sum(orders, 'total_amount') - sum(returns, 'total_amount'), collected };
}

export function useTodayMoney(tenantId: string) {
  return useQuery({ queryKey: ['home_today_money', tenantId], enabled: !!tenantId, staleTime: 30_000, queryFn: () => loadTodayMoney(tenantId) });
}

export interface TodayShift { id: string; staffName: string; status: string; startTime: string; sales: number }

/** The shifts open now or opened today, each with what was taken in it. */
export async function loadTodayShifts(tenantId: string, now = new Date()): Promise<TodayShift[]> {
  const { from } = appointmentDayRange(now);
  const { data, error } = await supabase.from('shifts').select('id, staff_name, status, start_time')
    .eq('tenant_id', tenantId).or(`start_time.gte.${from},status.eq.open`).order('start_time');
  if (error) throw error;
  const shifts = (data || []) as Array<{ id: string; staff_name: string; status: string; start_time: string }>;
  const sales = new Map<string, number>();
  if (shifts.length) {
    const pays = await readAll<any>((a, b) => supabase.from('payments').select('shift_id, amount')
      .in('shift_id', shifts.map((s) => s.id)).order('id').range(a, b));
    for (const p of pays) sales.set(p.shift_id, (sales.get(p.shift_id) || 0) + (Number(p.amount) || 0));
  }
  return shifts.map((s) => ({ id: s.id, staffName: s.staff_name, status: s.status, startTime: s.start_time, sales: sales.get(s.id) || 0 }));
}

export function useTodayShifts(tenantId: string) {
  return useQuery({ queryKey: ['home_today_shifts', tenantId], enabled: !!tenantId, staleTime: 30_000, queryFn: () => loadTodayShifts(tenantId) });
}
