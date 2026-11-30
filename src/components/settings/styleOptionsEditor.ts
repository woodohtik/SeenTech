import type { StyleGroup, StyleOption } from '../../constants/styleOptions';

/**
 * The shop's tailoring options, edited (seen-measurement-templates-task.md,
 * phase 5): the order of a group's options, hidden ones, and its own options
 * with their names and picture. Each change saves the whole group's rows,
 * so the order is the one the screen shows.
 */
export const STYLE_CUSTOM_LIMIT = 20;

export interface StyleOptionUpsert {
  tenant_id: string;
  group_key: string;
  option_key: string;
  kind: 'builtin' | 'custom';
  label_ar: string | null;
  label_en: string | null;
  label_ur: string | null;
  image_url: string | null;
  sort: number;
  hidden: boolean;
}

export function groupRows(tenantId: string, group: Pick<StyleGroup, 'key'>, list: readonly StyleOption[]): StyleOptionUpsert[] {
  return list.map((o, i) => ({
    tenant_id: tenantId, group_key: group.key, option_key: o.id, kind: o.kind,
    label_ar: o.kind === 'custom' ? o.labels?.ar ?? o.label ?? null : null,
    label_en: o.kind === 'custom' ? o.labels?.en ?? null : null,
    label_ur: o.kind === 'custom' ? o.labels?.ur ?? null : null,
    image_url: o.kind === 'custom' ? o.imageUrl : null,
    sort: i * 10, hidden: o.hidden,
  }));
}

export function moveOption(list: readonly StyleOption[], id: string, step: -1 | 1): StyleOption[] {
  const from = list.findIndex((o) => o.id === id);
  const to = from + step;
  if (from < 0 || to < 0 || to >= list.length) return [...list];
  const next = [...list];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}

export function toggleHidden(list: readonly StyleOption[], id: string): StyleOption[] {
  return list.map((o) => (o.id === id ? { ...o, hidden: !o.hidden } : o));
}

export interface StyleOptionNames { ar: string; en: string; ur: string }

/** The group's options with the shop's new one last. Throws enum_group, name_required or limit. */
export function addCustomOption(
  group: StyleGroup, names: StyleOptionNames, imageUrl: string | null,
  randomId: () => string = () => Math.random().toString(36).slice(2, 8).padEnd(6, '0'),
): StyleOption[] {
  if (group.enumType) throw new Error('enum_group');
  const ar = names.ar.trim();
  if (!ar) throw new Error('name_required');
  if (group.all.filter((o) => o.kind === 'custom').length >= STYLE_CUSTOM_LIMIT) throw new Error('limit');
  const opt: StyleOption = {
    id: `c_${randomId().toLowerCase().replace(/[^a-z0-9]/g, '0').slice(0, 16)}`,
    kind: 'custom', label: ar,
    labels: { ar, en: names.en.trim() || null, ur: names.ur.trim() || null },
    imageUrl, hidden: false,
  };
  return [...group.all, opt];
}
