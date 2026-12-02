/**
 * The activity log's details (seen-live-audit-round2-2026-12-02-task.md, T3):
 * a return was logged «… على الطلب 0b5e…-…» -- the order's internal id. The
 * page looks up the numbers of the orders named this way and shows «#23».
 * An id it does not know stays as it is.
 */
const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;

export function idsInDetails(details: readonly string[]): string[] {
  const out = new Set<string>();
  for (const d of details) for (const m of d.matchAll(UUID)) out.add(m[0].toLowerCase());
  return [...out];
}

export function withOrderNumbers(details: string, numbers: ReadonlyMap<string, string | number>): string {
  return details.replace(UUID, (id) => {
    const n = numbers.get(id.toLowerCase());
    return n === undefined ? id : `#${n}`;
  });
}
