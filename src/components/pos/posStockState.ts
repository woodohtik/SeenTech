import type { InventoryItem } from '../../types';

/**
 * A POS product's stock as its badge says it (seen-pos-product-grid-task.md):
 * «متوفر N» above the item's own reorder threshold, «باقي N» at or below it,
 * «نفد» at nothing, «خدمة» for a service, which has no stock.
 */
export type StockKind = 'in' | 'low' | 'out' | 'service';

export const isServiceItem = (item: InventoryItem) => Boolean((item as { is_service?: boolean }).is_service);

export function stockState(item: InventoryItem, stock: number): { kind: StockKind; qty: number } {
  if (isServiceItem(item)) return { kind: 'service', qty: stock };
  if (stock <= 0) return { kind: 'out', qty: stock };
  const threshold = Number(item.minThreshold) || 0;
  return { kind: stock <= threshold ? 'low' : 'in', qty: stock };
}
