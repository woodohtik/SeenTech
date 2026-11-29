import type { SizeCell } from './sizeMatrix';

/**
 * An order's people (seen-open-verticals-task.md, wave 3, item 4): from an
 * Excel sheet of the template's columns -- name, size, the embroidered name,
 * department -- and checked against the order's sizes.
 */
export const PEOPLE_TEMPLATE_HEADER = ['الاسم', 'المقاس', 'الاسم المطرّز', 'القسم'];
export const MAX_PEOPLE = 2000;

export interface PersonRow { name: string; size: string | null; embroidered_name: string | null; department: string | null }

const cell = (v: unknown) => String(v ?? '').trim();

export function parsePeopleRows(raw: readonly unknown[][]): PersonRow[] {
  const first = (raw[0] || []).map(cell);
  const hasHeader = first[0] === PEOPLE_TEMPLATE_HEADER[0] || /^name$/i.test(first[0] || '');
  const out: PersonRow[] = [];
  for (const row of raw.slice(hasHeader ? 1 : 0)) {
    const [name, size, emb, dep] = (row || []).map(cell);
    if (!name) continue;
    out.push({ name: name.slice(0, 120), size: size ? size.toUpperCase().slice(0, 20) : null, embroidered_name: emb ? emb.slice(0, 60) : null, department: dep ? dep.slice(0, 80) : null });
    if (out.length >= MAX_PEOPLE) break;
  }
  return out;
}

/** Sizes where the people listed and the pieces ordered differ. */
export function peopleSizeCheck(people: readonly { size: string | null }[], matrix: readonly SizeCell[]): { size: string; people: number; ordered: number }[] {
  const count = new Map<string, number>();
  for (const p of people) if (p.size) count.set(p.size, (count.get(p.size) || 0) + 1);
  const ordered = new Map<string, number>();
  for (const c of matrix) if (c.qty > 0) ordered.set(c.size, (ordered.get(c.size) || 0) + c.qty);
  const sizes = Array.from(new Set([...count.keys(), ...ordered.keys()]));
  return sizes.map((size) => ({ size, people: count.get(size) || 0, ordered: ordered.get(size) || 0 })).filter((r) => r.people !== r.ordered);
}
