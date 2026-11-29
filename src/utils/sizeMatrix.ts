/**
 * A line's size matrix (seen-open-verticals-task.md, wave 3, item 3): the
 * quantity of each size, and the metres one piece of that size takes. The
 * total sets the line's pieces (so its price), and qty x metres its cloth.
 * The sizes come from the shop's settings: letters, numbers, or its own list.
 */
export interface SizeCell { size: string; qty: number; meters: number }
export type SizeSystem = 'letters' | 'numbers' | 'custom';

export const SIZE_SYSTEMS: Record<Exclude<SizeSystem, 'custom'>, string[]> = {
  letters: ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL'],
  numbers: ['36', '38', '40', '42', '44', '46', '48', '50', '52', '54', '56'],
};

export function sizesFor(settings: { system?: SizeSystem | string | null; custom?: readonly string[] | null } | null | undefined): string[] {
  if (settings?.system === 'numbers') return SIZE_SYSTEMS.numbers;
  if (settings?.system === 'custom') {
    const list = Array.from(new Set((settings.custom || []).map((s) => String(s).trim()).filter(Boolean)));
    if (list.length) return list;
  }
  return SIZE_SYSTEMS.letters;
}

const whole = (n: unknown) => Math.max(0, Math.floor(Number(n) || 0));
const round2 = (n: number) => Math.round(n * 100) / 100;

export function matrixTotal(matrix: readonly SizeCell[] | null | undefined): number {
  return (matrix || []).reduce((s, c) => s + whole(c.qty), 0);
}

export function matrixMeters(matrix: readonly SizeCell[] | null | undefined): number {
  return round2((matrix || []).reduce((s, c) => s + whole(c.qty) * Math.max(0, Number(c.meters) || 0), 0));
}

export function matrixSummary(matrix: readonly SizeCell[] | null | undefined): string {
  return (matrix || []).filter((c) => whole(c.qty) > 0).map((c) => `${c.size}×${whole(c.qty)}`).join(' · ');
}

/** The shop's sizes in order, keeping what the line already has, else each size's default metres. */
export function withSizes(sizes: readonly string[], matrix: readonly SizeCell[] | null | undefined, defaultMeters: Record<string, number> = {}): SizeCell[] {
  return sizes.map((size) => {
    const had = (matrix || []).find((c) => c.size === size);
    return had ? { size, qty: whole(had.qty), meters: Number(had.meters) || 0 } : { size, qty: 0, meters: Number(defaultMeters[size]) || 0 };
  });
}
