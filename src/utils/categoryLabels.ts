/**
 * The name of an inventory item's category (seen-live-audit-round2-2026-12-02-task.md,
 * M3): the trade's categories, and the shop's own over them -- a category the
 * shop added showed as «أخرى» in the list, because only the trade's were read.
 */
export function categoryLabelMap(
  tradeCategories: readonly { category_key: string; label_ar: string }[],
  shopOptions: readonly { value: string; label: string }[],
): Map<string, string> {
  const map = new Map(tradeCategories.map((c) => [c.category_key, c.label_ar] as [string, string]));
  for (const o of shopOptions) map.set(o.value, o.label);
  return map;
}
