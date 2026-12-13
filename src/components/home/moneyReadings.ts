/**
 * seen-reports-by-role-study.md, phase 5b (ف11): a period's money comes
 * from the database (public.report_money_readings: one definition, its
 * cases in src/shared/readingsCases.json) -- net sales, money in by method,
 * what is owed by age. The home pages summed rows in the browser.
 */
import { supabase } from '../../lib/supabase/client';

type Money = number | null;
export interface RawMoneyReadings {
  from: string;
  to: string;
  sales: { orders: number; gross: Money; tax: Money; returns: Money; returns_tax: Money; net: Money; net_ex_tax: Money; avg_order: Money };
  discounts: { manual: number; offers: number } | null;
  collected: { total: number; by_method: Record<string, number> } | null;
  receivables: { as_of: string; total: number; d0_30: number; d31_60: number; d61_plus: number } | null;
  on_time: { delivered: number; on_time: number };
  turnaround_days: number | null;
  customers: { total: number; returning: number };
}

export interface Aging { upTo30: number; upTo60: number; over60: number; total: number }
export interface PeriodMoney {
  /** Sales booked in the period less its returns, with tax. */
  netSales: number;
  /** Money in over the period, by method. */
  collected: Record<string, number>;
  /** What is owed now, by age (not the period's). */
  aging: Aging;
}

const RIYADH = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh', year: 'numeric', month: '2-digit', day: '2-digit' });
/** The day in Riyadh as YYYY-MM-DD (the database's day). */
export const riyadhDate = (d: Date): string => RIYADH.format(d);
/** From the 1st of this month to today, in Riyadh. */
export function monthToDate(now: Date = new Date()) {
  const to = riyadhDate(now);
  return { from: `${to.slice(0, 8)}01`, to };
}

const n = (v: unknown) => Number(v) || 0;
export function toMoney(raw: RawMoneyReadings): PeriodMoney {
  const by = raw.collected?.by_method ?? {};
  const r = raw.receivables;
  return {
    netSales: n(raw.sales.net),
    collected: Object.fromEntries(Object.entries(by).map(([k, v]) => [k, n(v)])),
    aging: { upTo30: n(r?.d0_30), upTo60: n(r?.d31_60), over60: n(r?.d61_plus), total: n(r?.total) },
  };
}

/**
 * The money readings over Riyadh days [from, to] -- up to `until` when given
 * (the owner's today against the same day last week, to the same hour).
 */
export async function loadMoneyReadings(from: string, to: string, branchId?: string | null, until?: Date): Promise<RawMoneyReadings> {
  const args: Record<string, string> = { p_from: from, p_to: to };
  if (branchId) args.p_branch_id = branchId;
  if (until) args.p_until = until.toISOString();
  const { data, error } = await supabase.rpc('report_money_readings' as never, args as never);
  if (error) throw error;
  return data as unknown as RawMoneyReadings;
}
