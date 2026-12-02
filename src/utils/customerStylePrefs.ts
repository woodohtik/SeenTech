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
 * A customer's measurements as saved from the customer form
 * (seen-measurements-default-view-fields-style-on-order-task.md, phase 2): the
 * form no longer shows the tailoring options, so its style values are not
 * the customer's -- the ones already saved (from its orders, or its own link)
 * are kept.
 */
export function withStylePrefsKept(
  form: Record<string, unknown> | null | undefined,
  saved: Record<string, unknown> | null | undefined,
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...(form || {}) };
  for (const key of STYLE_PREF_KEYS) delete out[key];
  return { ...out, ...stylePrefsOf(saved) };
}
