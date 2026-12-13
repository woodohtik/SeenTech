import type { InventoryItem } from '../../types';

/** «الترتيب» in the POS (seen-pos-product-grid-task.md, Q2). */
export type PosSort = 'top' | 'name' | 'newest' | 'price';
export const POS_SORTS: PosSort[] = ['top', 'name', 'newest', 'price'];

const byName = (a: InventoryItem, b: InventoryItem) => a.name.localeCompare(b.name, 'ar');
const time = (item: InventoryItem) => {
  const t = item.created_at ? Date.parse(item.created_at) : NaN;
  return Number.isFinite(t) ? t : -Infinity;
};

/**
 * The products in the chosen order, a new array. «الأكثر مبيعاً»: by the
 * quantity sold in the last 30 days (`sold`, by item id), the unsold after
 * them by name. Ties are by name, so the order never jumps.
 */
export function sortPosProducts(items: readonly InventoryItem[], sort: PosSort, sold: Record<string, number>): InventoryItem[] {
  const list = [...items];
  if (sort === 'top') return list.sort((a, b) => (sold[b.id] || 0) - (sold[a.id] || 0) || byName(a, b));
  if (sort === 'newest') return list.sort((a, b) => time(b) - time(a) || byName(a, b));
  if (sort === 'price') return list.sort((a, b) => (Number(a.pricePerUnit) || 0) - (Number(b.pricePerUnit) || 0) || byName(a, b));
  return list.sort(byName);
}
