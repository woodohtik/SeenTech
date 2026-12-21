/** A list's quick dates on the phone (seen-mobile-first-task.md, phase 2): «الكل», today, the last seven days, this month. */
export type Period = 'all' | 'today' | 'week' | 'month';
export const PERIODS: readonly Period[] = ['all', 'today', 'week', 'month'];

const day = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** The dates a period sets, as the date fields hold them (YYYY-MM-DD); none for «الكل». */
export function periodRange(period: Period, now: Date = new Date()): [string, string] {
  if (period === 'all') return ['', ''];
  if (period === 'today') return [day(now), day(now)];
  const from = period === 'week' ? new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6) : new Date(now.getFullYear(), now.getMonth(), 1);
  return [day(from), day(now)];
}

/** The period two dates make, or null when they are no period's (picked by hand). */
export function periodOf(start: string, end: string, now: Date = new Date()): Period | null {
  return PERIODS.find((p) => { const [a, b] = periodRange(p, now); return a === start && b === end; }) ?? null;
}

export const periodLabelKey = (p: Period) => (p === 'all' ? 'mobile.orders.period_all' : `mobile.orders.${p}`);
