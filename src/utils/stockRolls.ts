import type { LabelData } from './labels';

/** A roll of cloth (stock_rolls; seen-open-verticals-task.md, wave 1, fabric stores item 2). */
export interface StockRoll {
  id: string;
  barcode: string;
  variantId: string | null;
  original: number;
  remaining: number;
  receivedAt: string;
}

/**
 * A label per roll: its own barcode (scanning it at the POS takes the metres
 * off that roll), its colour and what is left of it, at its colour's price.
 */
export function rollLabels(
  itemName: string,
  rolls: readonly StockRoll[],
  variantName: (id: string | null) => string,
  price: (variantId: string | null) => number,
  metersShort: string,
): LabelData[] {
  return rolls.map((r) => {
    const colour = variantName(r.variantId);
    const length = `${r.remaining} ${metersShort}`;
    return { key: r.id, name: itemName, variant: colour ? `${colour} · ${length}` : length, price: price(r.variantId), barcode: r.barcode };
  });
}
