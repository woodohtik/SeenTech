import type { VerticalCapabilities } from '../../types/expansion';

/** The two attributes a ready-made piece starts with, in this order; the add screen names them in its language. */
export type StartAttribute = 'size' | 'color';

export interface ProductStart {
  /** «قماش أو قطعة؟» at the top: only for a shop that sells by the metre. */
  kindChoice: boolean;
  /** «منتج بسيط» or «منتج متقدم (له سمات)». */
  mode: 'simple' | 'advanced';
  attributes: StartAttribute[];
  /** What the empty form starts with instead of a fabric by the roll. */
  form: { category?: string; unit?: string; conversionRate?: number };
}

/**
 * How a new product starts (seen-ready-made-vertical-task.md, phase 2 item 2). A shop that sells nothing by the
 * metre (ready-made clothing) adds a piece in its first category, with its size and colour first; any other shop
 * starts as before.
 */
export function productStartFor(
  capabilities: Pick<VerticalCapabilities, 'sells_by_length'>,
  categories: readonly { category_key: string; measure_kind?: string | null }[],
): ProductStart {
  if (capabilities.sells_by_length !== false) return { kindChoice: true, mode: 'simple', attributes: [], form: {} };
  const first = categories.find((c) => c.measure_kind !== 'length')?.category_key ?? 'ready_made';
  return { kindChoice: false, mode: 'advanced', attributes: ['size', 'color'], form: { category: first, unit: 'piece', conversionRate: 1 } };
}
