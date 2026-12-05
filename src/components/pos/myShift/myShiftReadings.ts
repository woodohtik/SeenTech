/**
 * «ورديتي» (seen-reports-by-role-study.md, section 3.4, phase 3): what the
 * cashier did in their own shift. Pure: the window loads the shift's rows.
 * Discounts are the manual ones (orders.discount_amount), the cashier's own
 * act; offers apply themselves. Cancelled orders count for nothing.
 */
const num = (v: unknown) => Number(v) || 0;

export function myShiftSummary(
  orders: ReadonlyArray<{ status: string | null; discount_amount: number | string | null }>,
  payments: ReadonlyArray<{ method: string | null; amount: number | string | null }>,
  returns: ReadonlyArray<{ total_amount: number | string | null }>,
) {
  const kept = orders.filter((o) => o.status !== 'cancelled');
  const discounted = kept.filter((o) => num(o.discount_amount) > 0);
  const by = new Map<string, number>();
  for (const p of payments) {
    const m = p.method || 'cash';
    by.set(m, (by.get(m) || 0) + num(p.amount));
  }
  return {
    invoices: kept.length,
    discounts: { count: discounted.length, amount: discounted.reduce((s, o) => s + num(o.discount_amount), 0) },
    byMethod: [...by].map(([method, amount]) => ({ method, amount })).filter((x) => x.amount !== 0).sort((a, b) => b.amount - a.amount),
    returns: { count: returns.length, amount: returns.reduce((s, r) => s + num(r.total_amount), 0) },
  };
}
