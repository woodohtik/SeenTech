/**
 * Tailoring options as data (seen-measurement-templates-task.md, phase 5):
 * the groups and their options of the task's table, and on top of them what
 * a shop changed (public.tenant_style_options) -- hidden, ordered, or its own
 * option with a name and a picture.
 *
 * Storage does not change:
 *   * today's options keep their ids (classic, mandarin, square ...), so
 *     old orders and customers read right (named by measurements.style.*);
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

// Each group and option by a key of its own, with the names Saudi tailors use (قلاب، حبة،
// الكم ...) -- not the keys the inventory screens share (seen-order-page-look-saudi-names-task.md).
// The stored ids stay (classic, mandarin ...): an old order reads with the new names.
const n = (group: string, id: string): StyleOptionDef => ({ id, labelKey: `measurements.style.${group}.${id}` });
const grp = (group: string) => `measurements.style_group.${group}`;

export const STYLE_GROUPS: readonly StyleGroupDef[] = [
  { key: 'collarType', labelKey: grp('collarType'), storage: 'column', enumType: false,
    options: [n('collarType', 'classic'), n('collarType', 'mandarin'), n('collarType', 'mandarin2')] },
  { key: 'collarTip', labelKey: grp('collarTip'), storage: 'attribute', enumType: false,
    options: [n('collarTip', 'square'), n('collarTip', 'round'), n('collarTip', 'angled')] },
  { key: 'collarPadding', labelKey: grp('collarPadding'), storage: 'column', enumType: true,
    options: [n('collarPadding', 'hard'), n('collarPadding', 'soft')] },
  { key: 'pocketShape', labelKey: grp('pocketShape'), storage: 'attribute', enumType: false,
    options: [n('pocketShape', 'pointed'), n('pocketShape', 'square'), n('pocketShape', 'round'), n('pocketShape', 'flap')] },
  { key: 'pocketType', labelKey: grp('pocketType'), storage: 'column', enumType: false,
    options: [n('pocketType', 'hidden'), n('pocketType', 'visible'), n('pocketType', 'none')] },
  { key: 'cuffStyle', labelKey: grp('cuffStyle'), storage: 'attribute', enumType: false,
    options: [n('cuffStyle', 'plain'), n('cuffStyle', 'button'), n('cuffStyle', 'cufflink')] },
  { key: 'cuffType', labelKey: grp('cuffType'), storage: 'column', enumType: false,
    options: [n('cuffType', 'square'), n('cuffType', 'round'), n('cuffType', 'angled')] },
  { key: 'jabzorShape', labelKey: grp('jabzorShape'), storage: 'attribute', enumType: false,
    options: [n('jabzorShape', 'pointed'), n('jabzorShape', 'square'), n('jabzorShape', 'round')] },
  { key: 'closureType', labelKey: grp('closureType'), storage: 'column', enumType: true,
    options: [n('closureType', 'buttons'), n('closureType', 'zipper'), n('closureType', 'snaps')] },
  { key: 'closureVisibility', labelKey: grp('closureVisibility'), storage: 'column', enumType: true,
    options: [n('closureVisibility', 'visible'), n('closureVisibility', 'hidden')] },
  { key: 'chestStyle', labelKey: grp('chestStyle'), storage: 'column', enumType: false,
    options: [n('chestStyle', 'plain'), n('chestStyle', 'pleated')] },
  { key: 'shoulderStyle', labelKey: grp('shoulderStyle'), storage: 'column', enumType: false,
    options: [n('shoulderStyle', 'plain'), n('shoulderStyle', 'padded'), n('shoulderStyle', 'double')] },
  { key: 'cuttingType', labelKey: grp('cuttingType'), storage: 'column', enumType: false,
    options: [n('cuttingType', 'saudi'), n('cuttingType', 'kuwaiti'), n('cuttingType', 'qatari'), n('cuttingType', 'omani'), n('cuttingType', 'emirati')] },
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

/** What a group offers to choose from, and a stored value it no longer offers (hidden, or from before), by its name. */
export function optionsWithStored(g: StyleGroup, value: unknown): StyleOption[] {
  if (typeof value !== 'string' || !value || isUnsetStyleValue(g.key, value) || g.options.some((o) => o.id === value)) return g.options;
  return [...g.options, g.all.find((o) => o.id === value) ?? { id: value, kind: 'custom', label: value, imageUrl: null, hidden: true }];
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
/**
 * The customer page's preferences by the part of the thobe
 * (seen-customer-page-style-prefs-home-tab-task.md, (ب)): five parts, each
 * with its heading. The order page keeps its one grid (question 4).
 */
export const STYLE_PARTS: readonly { key: string; labelKey: string; groups: readonly StyleGroupKey[] }[] = [
  { key: 'neck', labelKey: 'measurements.style_part.neck', groups: ['collarType', 'collarTip', 'collarPadding'] },
  { key: 'chest', labelKey: 'measurements.style_part.chest', groups: ['chestStyle', 'pocketShape', 'pocketType'] },
  { key: 'sleeve', labelKey: 'measurements.style_part.sleeve', groups: ['cuffStyle', 'cuffType', 'shoulderStyle'] },
  { key: 'closure', labelKey: 'measurements.style_part.closure', groups: ['jabzorShape', 'closureType', 'closureVisibility'] },
  { key: 'cutting', labelKey: 'measurements.style_part.cutting', groups: ['cuttingType'] },
];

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
