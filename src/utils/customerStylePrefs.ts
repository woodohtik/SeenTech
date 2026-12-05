import { isUnsetStyleValue } from '../constants/styleOptions';

/**
 * A customer's style preferences (seen-merchant-trial-test-2026-11-26.md,
 * phase 2 item 3, question 4's default): one place -- the style fields of
 * customers.measurements, the very fields an order line carries and the
 * shared VisualMeasurements picker edits (collar, cuff, pocket, chest,
 * shoulder, cutting, padding, closure). A new order is filled from them, and
 * each order writes its choices back. The old `customers.styles`
 * (neckShape, sleeveStyle) is no longer read.
 */
export const STYLE_PREF_KEYS = [
  'collarType', 'cuffType', 'pocketType', 'chestStyle', 'shoulderStyle',
  'cuttingType', 'collarPadding', 'closureType', 'closureVisibility',
  // seen-measurement-templates-task.md, phase 5: the new groups (the order line keeps them in attributes).
  'collarTip', 'pocketShape', 'cuffStyle', 'jabzorShape',
] as const;

export type StylePrefKey = typeof STYLE_PREF_KEYS[number];
export type StylePrefs = Partial<Record<StylePrefKey, string>>;

const present = (v: unknown) => typeof v === 'string' && v.trim() !== '';

/** The style fields a customer has saved (empty ones left out). */
export function stylePrefsOf(measurements: Record<string, unknown> | null | undefined): StylePrefs {
  const out: StylePrefs = {};
  for (const key of STYLE_PREF_KEYS) {
    const v = measurements?.[key];
    if (present(v)) out[key] = String(v);
  }
  return out;
}

/** An order line with the customer's preferences over its defaults. */
/**
 * The preferences a new order is filled with: not those of a group the shop
 * hid (seen-splash-pickers-style-groups-google-signup-task.md, question 5).
 */
export function offeredStylePrefs(prefs: StylePrefs, hiddenGroups: ReadonlySet<string>): StylePrefs {
  const out: StylePrefs = {};
  for (const [key, value] of Object.entries(prefs) as [keyof StylePrefs, string][]) {
    if (!hiddenGroups.has(key)) out[key] = value;
  }
  return out;
}

export function applyStylePrefs<T extends Record<string, unknown>>(line: T, prefs: StylePrefs): T {
  return { ...line, ...prefs };
}

/** The customer's measurements with an order line's style choices as their new preferences. */
export function mergeStylePrefs(measurements: Record<string, unknown> | null | undefined, line: Record<string, unknown>): Record<string, unknown> {
  return { ...(measurements || {}), ...stylePrefsOf(line) };
}

/**
 * A customer's measurements as saved from the customer page
 * (seen-customer-page-style-prefs-home-tab-task.md, phase 2): the page shows
 * the tailoring preferences again (the founder's decision of 5 December
 * reverses seen-measurements-default-view-fields-style-on-order-task.md's
 * phase 2), so what the form holds is the customer's. A preference nobody
 * chose, or one taken back, is not saved.
 */
export function withStylePrefsFromForm(form: Record<string, unknown> | null | undefined): Record<string, unknown> {
  const out: Record<string, unknown> = { ...(form || {}) };
  for (const key of STYLE_PREF_KEYS) if (!present(out[key])) delete out[key];
  return out;
}

/**
 * «مسح التفضيلات»: the 13 without a value (and so not saved), the
 * measurements as they are. Not '': three groups take only their own values
 * (collarPadding, closureType, closureVisibility), and '' stopped the save.
 */
export function withoutStylePrefs(values: Record<string, unknown> | null | undefined): Record<string, unknown> {
  const out: Record<string, unknown> = { ...(values || {}) };
  for (const key of STYLE_PREF_KEYS) out[key] = undefined;
  return out;
}

/** How many preferences are chosen («2 مختارة»): not an empty value, nor an old default that means none. */
export function countStylePrefs(values: Record<string, unknown> | null | undefined): number {
  return STYLE_PREF_KEYS.filter((key) => present(values?.[key]) && !isUnsetStyleValue(key, values?.[key])).length;
}

/**
 * A customer's measurements saved from a form that does not show the
 * tailoring preferences -- the quick «عميل جديد» of the order page and the
 * till: its style values are not the customer's, so the ones already saved
 * are kept (none, for a new customer). The customer page shows them and uses
 * withStylePrefsFromForm instead.
 */
export function withStylePrefsKept(
  form: Record<string, unknown> | null | undefined,
  saved: Record<string, unknown> | null | undefined,
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...(form || {}) };
  for (const key of STYLE_PREF_KEYS) delete out[key];
  return { ...out, ...stylePrefsOf(saved) };
}
