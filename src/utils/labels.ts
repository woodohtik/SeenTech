import { effectiveVariantPrice, type VariantPriceFields } from './variantRows';

/**
 * Product and roll labels (seen-open-verticals-task.md, wave 1, fabric stores
 * item 5): name, colour, price (per metre for cloth) and barcode, printed on
 * label paper -- 50x30 mm, the common size, by default.
 */
export const LABEL_SIZES = ['50x30', '40x25', '60x40'] as const;
export type LabelSize = (typeof LABEL_SIZES)[number];

export function normalizeLabelSize(v: unknown): LabelSize {
  return (LABEL_SIZES as readonly string[]).includes(String(v)) ? (v as LabelSize) : LABEL_SIZES[0];
}

export function labelSizeMm(size: LabelSize): { w: number; h: number } {
  const [w, h] = size.split('x').map(Number);
  return { w, h };
}

export interface LabelData {
  key: string;
  name: string;
  /** The colour / variant, or '' for the product itself. */
  variant: string;
  price: number;
  barcode: string;
}

/** At most this many labels in one print. */
export const MAX_LABELS = 200;

/**
 * The labels to print: `counts` maps 'base' (the product itself) or a
 * variant's id to how many of it. Each takes its own barcode and price.
 */
export function labelsFor(
  item: { id: string; name: string; pricePerUnit: number; barcode?: string | null },
  variants: readonly ({ id: string; name: string; barcode?: string | null } & VariantPriceFields)[],
  counts: Record<string, number>,
): LabelData[] {
  const out: LabelData[] = [];
  const push = (l: LabelData, n: unknown) => {
    const k = Math.max(0, Math.floor(Number(n) || 0));
    for (let i = 0; i < k && out.length < MAX_LABELS; i++) out.push(l);
  };
  push({ key: item.id, name: item.name, variant: '', price: Number(item.pricePerUnit) || 0, barcode: item.barcode || '' }, counts.base);
  for (const v of variants) {
    push({ key: v.id, name: item.name, variant: v.name, price: effectiveVariantPrice(item.pricePerUnit, v), barcode: v.barcode || '' }, counts[v.id]);
  }
  return out;
}

/**
 * The print document: one label per page at the label's size, with only the
 * labels' own markup and styles (nothing of the app's page or the invoice
 * styles of the print manager).
 */
export function labelPrintDocument(labelsHtml: string, size: LabelSize, dir: 'rtl' | 'ltr'): string {
  const { w, h } = labelSizeMm(size);
  return `<!doctype html><html dir="${dir}"><head><meta charset="utf-8"><title>labels</title><style>
@page { size: ${w}mm ${h}mm; margin: 0; }
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { width: ${w}mm; background: #fff; color: #000; font-family: system-ui, "Segoe UI", Tahoma, sans-serif; }
.seen-label { width: ${w}mm; height: ${h}mm; padding: 1.2mm 1.6mm; overflow: hidden; display: flex; flex-direction: column; align-items: center; justify-content: space-between; text-align: center; break-after: page; page-break-after: always; }
.seen-label:last-child { break-after: auto; page-break-after: auto; }
.seen-label .l-name { font-size: ${h <= 25 ? 7 : 8.5}pt; font-weight: 800; line-height: 1.15; max-height: 2.3em; overflow: hidden; }
.seen-label .l-meta { font-size: ${h <= 25 ? 6.5 : 7.5}pt; font-weight: 700; line-height: 1.2; }
.seen-label svg { max-width: 100%; height: auto; display: block; }
</style></head><body>${labelsHtml}</body></html>`;
}
