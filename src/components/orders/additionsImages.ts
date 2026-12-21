/**
 * The photos of a piece's «إضافات أخرى» (seen-order-inline-customer-task.md, item 3): storage paths in the order's
 * private folder, kept in the piece's attributes (`additions_images`), three at most. Shown on the measurement sheet
 * and in the order's details; never on the invoice.
 */
export const ADDITIONS_IMAGES_MAX = 3;

export function additionsImages(line: { attributes?: Record<string, unknown> | null } | null | undefined): string[] {
  const list = line?.attributes?.additions_images;
  return Array.isArray(list) ? list.filter((p): p is string => typeof p === 'string' && p.length > 0).slice(0, ADDITIONS_IMAGES_MAX) : [];
}
