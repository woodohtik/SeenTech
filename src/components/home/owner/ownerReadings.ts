/**
 * The owner's «الرئيسية» (seen-role-readings-gaps-task.md, Q1): every figure
 * from the functions the reports read -- report_money_readings (sales, money
 * in, what is owed), report_open_order_readings (late, ready and not
 * collected) and the reports' own profit (reports/profitLoss.ts).
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '../../../lib/supabase/client';
import { loadMoneyReadings, monthToDate, riyadhDate, toMoney, type PeriodMoney } from '../moneyReadings';
import type { RawOpenReadings } from '../openOrderReadings';
import type { HomeOrder } from '../../../utils/homeReadings';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** Today against the same day last week, both up to the same hour. */
export interface TodayVsLastWeek { today: PeriodMoney; lastWeek: PeriodMoney; lastWeekDay: string; change: number | null }

/** The change in percent; none when last week had nothing to compare with. */
export function percentChange(now: number, before: number): number | null {
  if (!before) return null;
  return Math.round(((now - before) / Math.abs(before)) * 1000) / 10;
}

export async function loadTodayVsLastWeek(now: Date = new Date()): Promise<TodayVsLastWeek> {
  const then = new Date(now.getTime() - WEEK_MS);
  const today = riyadhDate(now);
  const lastWeekDay = riyadhDate(then);
  const [a, b] = await Promise.all([loadMoneyReadings(today, today, null, now), loadMoneyReadings(lastWeekDay, lastWeekDay, null, then)]);
  const t = toMoney(a);
  const l = toMoney(b);
  return { today: t, lastWeek: l, lastWeekDay, change: percentChange(t.netSales, l.netSales) };
}

export function useTodayVsLastWeek(tenantId: string) {
  return useQuery({ queryKey: ['owner_today_vs_last_week', tenantId], enabled: !!tenantId, staleTime: 30_000, queryFn: () => loadTodayVsLastWeek() });
}

/** The late orders: how many, what they still owe, the list. */
export function lateList(raw: RawOpenReadings, byId: ReadonlyMap<string, HomeOrder>) {
  const orders = raw.late.ids.map((id) => byId.get(id)).filter((o): o is HomeOrder => !!o);
  return { count: raw.late.ids.length, remaining: orders.reduce((s, o) => s + (Number(o.remainingAmount) || 0), 0), orders };
}

export interface BranchRow { id: string; name: string; netSales: number | null; late: number; delivered: number; onTime: number }

/** The on-time share in percent, or none when nothing was delivered. */
export const onTimeRate = (r: Pick<BranchRow, 'delivered' | 'onTime'>): number | null =>
  r.delivered > 0 ? Math.round((r.onTime / r.delivered) * 100) : null;

/**
 * Each branch side by side for the month so far: its net sales and its
 * on-time deliveries (report_money_readings on that branch), and its late
 * orders now (report_open_order_readings on that branch).
 */
export async function loadBranchComparison(tenantId: string, now: Date = new Date()): Promise<BranchRow[]> {
  const { data, error } = await supabase.from('branches').select('id, name').eq('tenant_id', tenantId).order('name');
  if (error) throw error;
  const branches = (data || []) as Array<{ id: string; name: string }>;
  if (branches.length < 2) return branches.map((b) => ({ id: b.id, name: b.name, netSales: null, late: 0, delivered: 0, onTime: 0 }));
  const { from, to } = monthToDate(now);
  return Promise.all(branches.map(async (b) => {
    const [money, open] = await Promise.all([
      loadMoneyReadings(from, to, b.id),
      supabase.rpc('report_open_order_readings' as never, { p_branch_id: b.id } as never),
    ]);
    if (open.error) throw open.error;
    const raw = open.data as unknown as RawOpenReadings;
    return {
      id: b.id, name: b.name,
      netSales: money.sales.net === null ? null : Number(money.sales.net) || 0,
      late: raw.late.ids.length,
      delivered: Number(money.on_time.delivered) || 0,
      onTime: Number(money.on_time.on_time) || 0,
    };
  }));
}

export function useBranchComparison(tenantId: string) {
  return useQuery({ queryKey: ['owner_branch_comparison', tenantId], enabled: !!tenantId, staleTime: 60_000, queryFn: () => loadBranchComparison(tenantId) });
}
