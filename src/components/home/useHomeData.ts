import { useQuery } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase/client';
import { appointmentDayRange } from '../dashboard/UpcomingAppointments';
import { loadMoneyReadings, riyadhDate, toMoney } from './moneyReadings';

/**
 * The data behind the home pages (seen-reports-by-role-study.md, phase 3).
 * Read under the caller's own policies -- a locked branch manager gets their
 * branch's rows (phase 2). The open orders' readings: openOrderReadings.ts.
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

export interface TodayMoney {
  /** Sales booked today less today's returns. */
  netSales: number;
  /** Money in today, by method. */
  collected: Record<string, number>;
}

export async function loadTodayMoney(_tenantId: string, now = new Date()): Promise<TodayMoney> {
  // Counted in the database (seen-reports-by-role-study.md, phase 5b).
  const day = riyadhDate(now);
  const { netSales, collected } = toMoney(await loadMoneyReadings(day, day));
  return { netSales, collected };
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
