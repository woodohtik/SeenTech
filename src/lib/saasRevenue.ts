/**
 * The platform's revenue figures, as get_saas_revenue_report returns them
 * (seen-superadmin-audit-2026-12-10-task.md, phase 1). The dashboard and the
 * financial reports read these, and calculate nothing of their own.
 */
export interface RevenueReport {
  totalRevenue: number;
  /** The monthly share of the payments that cover today. */
  mrr: number;
  /** The same, a month ago -- for the growth figure. */
  mrrPrev: number;
  arr: number;
  arpu: number;
  payingShops: number;
  monthly: { monthStart: string; revenue: number }[];
  /** Shops on a paid plan with no payment covering today. */
  unpaidPaidPlan: string[];
}

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

export function parseRevenueReport(raw: unknown): RevenueReport {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const monthly = Array.isArray(r.monthly) ? r.monthly : [];
  const unpaid = Array.isArray(r.unpaid_paid_plan) ? r.unpaid_paid_plan : [];
  return {
    totalRevenue: num(r.total_revenue),
    mrr: num(r.mrr),
    mrrPrev: num(r.mrr_prev),
    arr: num(r.arr),
    arpu: num(r.arpu),
    payingShops: num(r.paying_shops),
    monthly: monthly.map((m: { month_start?: string; revenue?: unknown }) => ({ monthStart: String(m.month_start ?? ''), revenue: num(m.revenue) })),
    unpaidPaidPlan: unpaid.map(String),
  };
}

/** A plan's price a month: a yearly plan's price over 12, to the halala. */
export function monthlyEquivalent(price: number, billingPeriod: string | null | undefined): number {
  const monthly = billingPeriod === 'month' ? price : price / 12;
  return Math.round(monthly * 100) / 100;
}

/** This month against last month, in percent; null when there was no last month. */
export function growthPercent(current: number, previous: number): number | null {
  if (!(previous > 0)) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

/** «تقديري (24 شهر)»: the months the lifetime value assumes. */
export const LTV_MONTHS = 24;

export function estimatedLtv(arpu: number): number {
  return Math.round(arpu * LTV_MONTHS * 100) / 100;
}

/** The twelve month names in the reader's language (Gregorian). */
export function monthNames(locale: string): string[] {
  const fmt = new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' });
  return Array.from({ length: 12 }, (_, i) => fmt.format(new Date(Date.UTC(2026, i, 15))));
}

/** The last 12 months to `now`, each with its payments (0 for a month with none). */
export function revenueByMonth(monthly: RevenueReport['monthly'], now: Date, locale: string): { key: string; label: string; revenue: number }[] {
  const names = monthNames(locale);
  const byKey = new Map(monthly.map((m) => [m.monthStart.slice(0, 7), m.revenue]));
  return Array.from({ length: 12 }, (_, i) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11 + i, 1));
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    return { key, label: names[d.getUTCMonth()], revenue: byKey.get(key) ?? 0 };
  });
}
