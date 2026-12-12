import { useQuery } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import { loadMoneyReadings, riyadhDate, type RawMoneyReadings } from './moneyReadings';
import { loadAttention, type RawAttention } from './attentionReadings';

/**
 * «ملخص الأسبوع» (seen-reports-by-role-study.md, section 6 and phase 6b): the
 * last full week, Saturday to Friday (Riyadh) -- net sales, on time and
 * late, the tailor who brought most orders to «جاهز», the cash differences.
 * Counted in the database (report_money_readings, report_attention); sent
 * by the owner with WhatsApp's own picker, never on its own.
 */
export interface Weekly {
  from: string; to: string; orders: number; net: number;
  delivered: number; onTime: number; onTimePct: number | null; late: number;
  bestTailor: { name: string; orders: number } | null;
  /** The week's shortages (negative) and overages apart: one never cancels the other (seen-readings-design-task.md, Q1). */
  cashFlagged: number; cashShort: number; cashOver: number;
}

const FRIDAY = 5;
const shift = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** The Saturday-to-Friday week that ended before `today` (a Riyadh date). */
export function lastFullWeek(today: string) {
  const dow = new Date(`${today}T00:00:00Z`).getUTCDay();
  const back = (dow - FRIDAY + 7) % 7 || 7;
  const to = shift(today, -back);
  return { from: shift(to, -6), to };
}

export function toWeekly(week: { from: string; to: string }, money: RawMoneyReadings, attention: RawAttention): Weekly {
  const delivered = Number(money.on_time.delivered);
  const onTime = Number(money.on_time.on_time);
  const best = attention.tailors_ready[0];
  return {
    from: week.from, to: week.to,
    orders: Number(money.sales.orders), net: Number(money.sales.net ?? 0),
    delivered, onTime, onTimePct: delivered > 0 ? Math.round((onTime / delivered) * 100) : null, late: delivered - onTime,
    bestTailor: best ? { name: best.tailor_name ?? '—', orders: Number(best.orders) } : null,
    cashFlagged: attention.cash.flagged.length,
    cashShort: attention.cash.by_cashier.reduce((s, c) => s + (Number(c.short) || 0), 0),
    cashOver: attention.cash.by_cashier.reduce((s, c) => s + (Number(c.over) || 0), 0),
  };
}

/**
 * The shop's words for the summary: `workshop` false (no orders module, a
 * fabric shop) leaves out on time, late and the best tailor; `term` turns a
 * key into the activity's own (a furniture workshop's «فني», useVerticalTerms).
 */
export interface WeeklyWords { workshop: boolean; term: (key: string) => string }
const TAILORING: WeeklyWords = { workshop: true, term: (k) => k };

/** The summary as a WhatsApp message, one reading a line. */
export function weeklyText(t: TFunction, w: Weekly, money: (n: number) => string, words: WeeklyWords = TAILORING): string {
  const k = words.term;
  return [
    t('home.weekly.title_for', { from: w.from, to: w.to }),
    t('home.weekly.sales', { amount: money(w.net), count: w.orders }),
    ...(words.workshop ? [
      w.onTimePct === null ? t('home.weekly.no_deliveries') : t('home.weekly.on_time', { pct: w.onTimePct, on: w.onTime, n: w.delivered }),
      t('home.weekly.late', { count: w.late }),
      w.bestTailor ? t(k('home.weekly.best_tailor'), { name: w.bestTailor.name, count: w.bestTailor.orders }) : t(k('home.weekly.no_tailor')),
    ] : []),
    t('home.weekly.cash', { count: w.cashFlagged, short: money(Math.abs(w.cashShort)), over: money(w.cashOver) }),
  ].join('\n');
}

export async function loadWeekly(branchId: string | null, now = new Date()): Promise<Weekly> {
  const week = lastFullWeek(riyadhDate(now));
  const [money, attention] = await Promise.all([loadMoneyReadings(week.from, week.to, branchId), loadAttention(week.from, week.to, branchId)]);
  return toWeekly(week, money, attention);
}

export function useWeekly(tenantId: string | undefined, branchId: string | null) {
  return useQuery({ queryKey: ['home_weekly', tenantId, branchId], enabled: !!tenantId, staleTime: 5 * 60_000, queryFn: () => loadWeekly(branchId) });
}
