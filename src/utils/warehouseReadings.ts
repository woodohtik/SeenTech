/**
 * The warehouse keeper's readings (seen-reports-by-role-study.md, section
 * 3.7, phase 3). Pure: the home page loads the rows, these count them.
 */

const round2 = (n: number) => Math.round(n * 100) / 100;
const num = (v: unknown) => Number(v) || 0;

export interface ShortageRow { fabric_id: string | null; order_id: string | null; needed: number | string | null; deducted: number | string | null }

/**
 * «حاجة القماش مقابل المخزون»: the open fabric shortages (orders whose cloth
 * could not all be taken from stock, fabric_shortages), by fabric -- how
 * much is still short, for how many orders, and what is in stock now.
 */
export function fabricNeed(rows: ReadonlyArray<ShortageRow>, items: ReadonlyMap<string, { name: string; quantity: number | string | null }>) {
  const by = new Map<string, { short: number; orders: Set<string> }>();
  for (const r of rows) {
    const short = num(r.needed) - num(r.deducted);
    if (!r.fabric_id || short <= 0) continue;
    const e = by.get(r.fabric_id) ?? { short: 0, orders: new Set<string>() };
    e.short += short;
    if (r.order_id) e.orders.add(r.order_id);
    by.set(r.fabric_id, e);
  }
  return [...by].map(([fabricId, e]) => ({
    fabricId, name: items.get(fabricId)?.name ?? '', short: round2(e.short), orders: e.orders.size, inStock: round2(num(items.get(fabricId)?.quantity)),
  })).sort((a, b) => b.short - a.short);
}

/** The last approved stocktake's differences: the lines that differ, the costliest first. */
export function stockTakeDifferences(rows: ReadonlyArray<{ product_name: string | null; variance_qty: number | string | null; total_variance_cost: number | string | null }>) {
  const lines = rows
    .map((r) => ({ name: r.product_name ?? '', qty: num(r.variance_qty), cost: num(r.total_variance_cost) }))
    .filter((l) => l.qty !== 0)
    .sort((a, b) => Math.abs(b.cost) - Math.abs(a.cost));
  return { lines, netCost: round2(lines.reduce((s, l) => s + l.cost, 0)) };
}
