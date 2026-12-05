/**
 * The accountant's readings (seen-reports-by-role-study.md, section 3.3,
 * phase 3). Pure: the home page loads the rows, these count them.
 */
import { getOrderPhase } from './orderStage';

const DAY = 24 * 60 * 60 * 1000;
const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

export interface DebtRow { remaining_amount: number | string | null; status: string | null; order_date: string | null; delivery_date: string | null }

/**
 * «أعمار الديون» (section 2): what customers owe, by age -- 0 to 30 days, 31
 * to 60, over 60 -- counted from the delivery date once delivered, otherwise
 * from the order date. Cancelled orders owe nothing.
 */
export function debtAging(rows: ReadonlyArray<DebtRow>, now: Date = new Date()) {
  const out = { upTo30: 0, upTo60: 0, over60: 0, total: 0 };
  const today = midnight(now).getTime();
  for (const r of rows) {
    const owed = Number(r.remaining_amount) || 0;
    if (owed <= 0) continue;
    const phase = getOrderPhase({ status: r.status }, []);
    if (phase === 'cancelled') continue;
    const from = (phase === 'delivered' ? r.delivery_date : null) ?? r.order_date;
    const at = from ? midnight(new Date(from.slice(0, 10) + 'T00:00:00')).getTime() : today;
    const days = Math.round((today - at) / DAY);
    if (days <= 30) out.upTo30 += owed; else if (days <= 60) out.upTo60 += owed; else out.over60 += owed;
    out.total += owed;
  }
  return out;
}

/** A cash difference beyond this, either way, shows red (question 6). */
export const CASH_DIFFERENCE_LIMIT = 10;

export function flagShiftDifferences(rows: ReadonlyArray<{ id: string; staff_name: string | null; end_time: string | null; discrepancy: number | string | null }>) {
  return rows.map((r) => {
    const difference = Number(r.discrepancy) || 0;
    return { id: r.id, staffName: r.staff_name ?? '', endTime: r.end_time, difference, flagged: Math.abs(difference) > CASH_DIFFERENCE_LIMIT };
  });
}

/** This month: from its first local midnight to the next month's. */
export function monthRange(now: Date = new Date()) {
  return { from: new Date(now.getFullYear(), now.getMonth(), 1).toISOString(), to: new Date(now.getFullYear(), now.getMonth() + 1, 1).toISOString() };
}

/** A VAT quarter (1-4) of a year, as local midnights. */
export function quarterRange(year: number, quarter: number) {
  return { from: new Date(year, (quarter - 1) * 3, 1).toISOString(), to: new Date(year, quarter * 3, 1).toISOString() };
}
