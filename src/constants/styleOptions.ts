/**
 * Tailoring options as data (seen-measurement-templates-task.md, phase 5):
 * the groups and their options of the task's table, and on top of them what
 * a shop changed (public.tenant_style_options) -- hidden, ordered, or its own
 * option with a name and a picture.
 *
 * Storage does not change:
 *   * today's options keep their ids (classic, mandarin, square ...) and
 *     their translation keys, so old orders and customers read right;
 *   * the groups that existed stay in their order_items columns and their
 *     customer keys; the new ones (collarTip, pocketShape, cuffStyle,
 *     jabzorShape) ride in the line's attributes and the customer's
 *     measurements (STYLE_PREF_KEYS), so the next order is filled from them;
 *   * three groups are database enums (collar_padding, closure_type,
 *     closure_visibility): they take the system's options only ("snaps" added).
 */
export type StyleGroupKey =
  | 'collarType' | 'collarTip' | 'collarPadding' | 'pocketShape' | 'pocketType' | 'cuffStyle' | 'cuffType'
  | 'jabzorShape' | 'closureType' | 'closureVisibility' | 'chestStyle' | 'shoulderStyle' | 'cuttingType';

export interface StyleOptionDef { id: string; labelKey: string }
export interface StyleGroupDef { key: StyleGroupKey; labelKey: string; storage: 'column' | 'attribute'; enumType: boolean; options: StyleOptionDef[] }

const o = (id: string, labelKey: string): StyleOptionDef => ({ id, labelKey });
const n = (group: string, id: string) => o(id, `measurements.style.${group}.${id}`);

export const STYLE_GROUPS: readonly StyleGroupDef[] = [
  { key: 'collarType', labelKey: 'inventory.collar_type', storage: 'column', enumType: false,
    options: [o('classic', 'customers.visual_classic'), o('mandarin', 'customers.visual_mandarin'), n('collarType', 'mandarin2')] },
  { key: 'collarTip', labelKey: 'measurements.style_group.collarTip', storage: 'attribute', enumType: false,
    options: [n('collarTip', 'square'), n('collarTip', 'round'), n('collarTip', 'angled')] },
  { key: 'collarPadding', labelKey: 'orders.padding_type', storage: 'column', enumType: true,
    options: [o('hard', 'orders.padding_hard'), o('soft', 'orders.padding_soft')] },
  { key: 'pocketShape', labelKey: 'measurements.style_group.pocketShape', storage: 'attribute', enumType: false,
    options: [n('pocketShape', 'pointed'), n('pocketShape', 'square'), n('pocketShape', 'round'), n('pocketShape', 'flap')] },
  { key: 'pocketType', labelKey: 'inventory.pocket_type', storage: 'column', enumType: false,
    options: [o('hidden', 'inventory.pocket_hidden'), o('visible', 'inventory.status_visible'), n('pocketType', 'none')] },
  { key: 'cuffStyle', labelKey: 'measurements.style_group.cuffStyle', storage: 'attribute', enumType: false,
    options: [n('cuffStyle', 'plain'), n('cuffStyle', 'button'), n('cuffStyle', 'cufflink')] },
  { key: 'cuffType', labelKey: 'inventory.cuff_type', storage: 'column', enumType: false,
    options: [o('square', 'customers.visual_square'), o('round', 'customers.visual_round'), n('cuffType', 'angled')] },
  { key: 'jabzorShape', labelKey: 'measurements.style_group.jabzorShape', storage: 'attribute', enumType: false,
    options: [n('jabzorShape', 'pointed'), n('jabzorShape', 'square'), n('jabzorShape', 'round')] },
  { key: 'closureType', labelKey: 'measurements.closure_type', storage: 'column', enumType: true,
    options: [o('buttons', 'inventory.button'), o('zipper', 'measurements.zipper'), n('closureType', 'snaps')] },
  { key: 'closureVisibility', labelKey: 'measurements.closure_visibility', storage: 'column', enumType: true,
    options: [o('visible', 'inventory.status_visible'), o('hidden', 'inventory.pocket_hidden')] },
  { key: 'chestStyle', labelKey: 'measurements.chest_design', storage: 'column', enumType: false,
    options: [o('plain', 'inventory.chest_plain'), o('pleated', 'customers.visual_pleated')] },
  { key: 'shoulderStyle', labelKey: 'measurements.shoulder_design', storage: 'column', enumType: false,
    options: [o('plain', 'inventory.chest_plain'), o('padded', 'customers.visual_padded'), o('double', 'customers.visual_double')] },
  { key: 'cuttingType', labelKey: 'measurements.cutting_type', storage: 'column', enumType: false,
    options: [o('saudi', 'customers.cutting_saudi'), o('kuwaiti', 'customers.cutting_kuwaiti'), o('qatari', 'customers.cutting_qatari'), o('omani', 'customers.cutting_omani'), o('emirati', 'customers.cutting_emirati')] },
];

/** The new groups, in an order line's attributes (no column each). */
export const STYLE_ATTRIBUTE_KEYS = STYLE_GROUPS.filter((g) => g.storage === 'attribute').map((g) => g.key);

export const isEnumStyleGroup = (key: string) => STYLE_GROUPS.some((g) => g.key === key && g.enumType);

/** A shop option's id: c_ and 3-16 letters or digits (the database checks the same). */
export const CUSTOM_OPTION_KEY_RE = /^c_[a-z0-9]{3,16}$/;

/** A row of public.tenant_style_options. */
export interface StyleOptionRow {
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

/**
 * A row of public.tenant_style_groups: a whole group hidden by the shop
 * (seen-splash-pickers-style-groups-google-signup-task.md, phase 4). No row: shown.
 */
export interface StyleGroupRow {
  group_key: string;
  hidden: boolean;
}

export interface StyleOption {
  id: string;
  kind: 'builtin' | 'custom';
  labelKey?: string;
  /** A shop option's name (Arabic); labels for the printed sheet. */
  label?: string;
  labels?: { ar: string; en: string | null; ur: string | null };
  imageUrl: string | null;
  hidden: boolean;
}

export interface StyleGroup {
  key: StyleGroupKey; labelKey: string; storage: 'column' | 'attribute'; enumType: boolean; options: StyleOption[]; all: StyleOption[];
  /** The shop hid the whole group: not offered on a new order or customer (its stored values still named). */
  hidden: boolean;
}

/**
 * The groups as the shop has them: `options` to choose from (in its order,
 * not hidden), `all` to name a stored value (hidden ones included). Always
 * the 13 groups -- a group the shop hid is marked `hidden` (an old value
 * still needs its group's name); offeredStyleGroups leaves those out.
 */
export function resolveStyleOptions(rows: readonly StyleOptionRow[] | null | undefined, groupRows?: readonly StyleGroupRow[] | null): StyleGroup[] {
  const hiddenGroups = new Set((groupRows || []).filter((r) => r.hidden).map((r) => r.group_key));
  return STYLE_GROUPS.map((g) => {
    const mine = (rows || []).filter((r) => r.group_key === g.key);
    const byKey = new Map(mine.map((r) => [r.option_key, r]));
    // A built-in option the shop has no row for (one added later, like «قطري») takes its place right
    // after the option before it in the definition, also in a saved order (seen-style-drawings-redesign-task.md).
    // The first option, with nothing before it, keeps the end (1000) as it always did.
    let prev: number | null = null;
    const items: { opt: StyleOption; order: number }[] = g.options.map((def, i) => {
      const r = byKey.get(def.id);
      prev = r ? r.sort : prev === null ? 1000 + i : prev + 0.001;
      return { order: prev, opt: { id: def.id, kind: 'builtin', labelKey: def.labelKey, imageUrl: null, hidden: !!r?.hidden } };
    });
    if (!g.enumType) {
      for (const r of mine) {
        if (r.kind !== 'custom' || !r.label_ar || !CUSTOM_OPTION_KEY_RE.test(r.option_key)) continue;
        items.push({
          order: r.sort,
          opt: { id: r.option_key, kind: 'custom', label: r.label_ar, labels: { ar: r.label_ar, en: r.label_en, ur: r.label_ur }, imageUrl: r.image_url, hidden: r.hidden },
        });
      }
    }
    items.sort((a, b) => a.order - b.order);
    const all = items.map((i) => i.opt);
    return { key: g.key, labelKey: g.labelKey, storage: g.storage, enumType: g.enumType, all, options: all.filter((x) => !x.hidden), hidden: hiddenGroups.has(g.key) };
  });
}

/** The groups a new order or customer offers: the ones the shop did not hide. */
export const offeredStyleGroups = (groups: readonly StyleGroup[]): StyleGroup[] => groups.filter((g) => !g.hidden);

export const STYLE_GROUP_COLUMNS = 'group_key, hidden';

/**
 * The order form's old defaults, which match no option -- collar and cuff
 * 'plain', pocket 'single' -- saved on orders where nothing was picked: read
 * as not chosen (no chip, nothing ticked, nothing pressed).
 */
const UNSET_VALUES: Partial<Record<StyleGroupKey, readonly string[]>> = { collarType: ['plain'], cuffType: ['plain'], pocketType: ['single'] };
export const isUnsetStyleValue = (group: string, value: unknown): boolean =>
  typeof value === 'string' && !!UNSET_VALUES[group as StyleGroupKey]?.includes(value);

/** A stored value's name: the option's, a shop option's own (even hidden), or the value itself -- never «unknown». */
export function styleOptionLabel(group: string, value: string, groups: readonly StyleGroup[], t: (key: string) => string): string {
  const opt = groups.find((g) => g.key === group)?.all.find((x) => x.id === value);
  if (!opt) return value;
  return opt.label ?? t(opt.labelKey!);
}

export const STYLE_OPTION_COLUMNS = 'group_key, option_key, kind, label_ar, label_en, label_ur, image_url, sort, hidden';

// The signed-in shop's options, once loaded, for the plain display helpers
// (the work card, the customer's preferences) -- like activeMeasurementTemplate.
// Unset: the built-in options.
let active: StyleGroup[] = resolveStyleOptions([]);

export function setActiveStyleOptions(rows: readonly StyleOptionRow[] | null | undefined, groupRows?: readonly StyleGroupRow[] | null) {
  active = resolveStyleOptions(rows, groupRows);
}

export function activeStyleOptions(): StyleGroup[] {
  return active;
}

export interface StyleEntry { group: StyleGroupKey; groupLabel: string; value: string; label: string; option: Pick<StyleOption, 'id' | 'imageUrl'> }

/**
 * The options chosen on an order line or a customer, in the table's order,
 * each by its group's and its own name (an old value by itself).
 */
export function styleEntries(
  values: object | null | undefined, groups: readonly StyleGroup[], t: (key: string) => string,
  only?: readonly StyleGroupKey[],
): StyleEntry[] {
  const source = (values || {}) as Record<string, unknown>;
  const out: StyleEntry[] = [];
  for (const g of groups) {
    if (only && !only.includes(g.key)) continue;
    const value = source[g.key];
    if (typeof value !== 'string' || !value.trim() || isUnsetStyleValue(g.key, value)) continue;
    const opt = g.all.find((x) => x.id === value);
    out.push({ group: g.key, groupLabel: t(g.labelKey), value, label: styleOptionLabel(g.key, value, groups, t), option: opt ?? { id: value, imageUrl: null } });
  }
  return out;
}
