import type { PurchaseOrderItem } from '../../types';
import { safeRound } from '../../utils/fabricUomConverter';

/** A return line, with the most that can go back (what the purchase order bought). */
export type ReturnLine = PurchaseOrderItem & { maxQuantity?: number };

/**
 * The lines of a return started from a purchase order: its items, each
 * capped at the quantity the order bought
 * (seen-live-audit-round3-2026-12-03-task.md T2).
 */
export function returnLinesFromOrder(items: PurchaseOrderItem[]): ReturnLine[] {
  return items.map((item) => ({ ...item, maxQuantity: Number(item.quantity) || 0 }));
}

/** The line with a new quantity, kept above zero and within what was bought; base quantity and total follow. */
export function withLineQuantity(line: ReturnLine, quantity: number): ReturnLine {
  const max = line.maxQuantity ?? Infinity;
  const q = safeRound(Math.min(Math.max(Number(quantity) || 0, 0.01), max), 4);
  return {
    ...line,
    quantity: q,
    baseQuantity: safeRound(q * (Number(line.conversionRate) || 1), 4),
    total: safeRound(q * (Number(line.pricePerUnit) || 0), 2),
  };
}
