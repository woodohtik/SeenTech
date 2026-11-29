/**
 * What a whole order needs before cutting (seen-open-verticals-task.md,
 * wave 3, item 7): each line's cloth from stock (its metres, the sizes'
 * sum on a specialty line), and each piece type's components x its pieces;
 * against the stock, the short ones first. And a draft purchase order for
 * what is short, in each item's purchase unit (rounded up); the price and
 * supplier are the buyer's to fill.
 */
export interface NeedLine { garmentType?: string | null; quantity?: number | string; fabricId?: string | null; consumedMeters?: number | string }
export interface ComponentDefault { garment_type: string; item_id: string; quantity: number }
export interface ItemInfo { name: string; unit?: string | null; conversion_rate?: number | null }
export interface Need { itemId: string; name: string; needed: number; available: number; short: number }

const round2 = (n: number) => Math.round(n * 100) / 100;

export function materialsNeed(
  lines: readonly NeedLine[], components: readonly ComponentDefault[],
  items: Record<string, ItemInfo>, stock: Record<string, number>,
): Need[] {
  const needed = new Map<string, number>();
  const add = (id: string, n: number) => { if (id && n > 0) needed.set(id, (needed.get(id) || 0) + n); };
  for (const l of lines) {
    if (l.fabricId) add(l.fabricId, Number(l.consumedMeters) || 0);
    const pieces = Math.max(0, Math.floor(Number(l.quantity) || 0));
    for (const c of components) if (c.garment_type === l.garmentType) add(c.item_id, c.quantity * pieces);
  }
  return Array.from(needed, ([itemId, n]) => {
    const available = Math.max(0, Number(stock[itemId]) || 0);
    const need = round2(n);
    return { itemId, name: items[itemId]?.name || '', needed: need, available, short: round2(Math.max(0, need - available)) };
  }).sort((a, b) => Number(b.short > 0) - Number(a.short > 0) || a.name.localeCompare(b.name, 'ar'));
}

export function shortagePurchaseLines(needs: readonly Need[], items: Record<string, ItemInfo>) {
  return needs.filter((n) => n.short > 0).map((n) => {
    const per = Math.max(1, Number(items[n.itemId]?.conversion_rate) || 1);
    const quantity = Math.ceil(n.short / per - 1e-9);
    return { item_id: n.itemId, name: n.name, quantity, unit: items[n.itemId]?.unit || 'piece', conversion_rate: per, base_quantity: round2(quantity * per), price_per_unit: 0, total: 0 };
  });
}
