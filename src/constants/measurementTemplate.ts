import {
  MEASUREMENT_FIELDS, WOMENS_MEASUREMENT_FIELDS, measurementLabelKey,
  type MeasurementSetKey, type MeasurementZone,
} from './measurementFields';
import { MEASUREMENT_LIBRARY, CUSTOM_FIELD_KEY_RE, isCustomValueKey } from './measurementLibrary';

export { MEASUREMENT_LIBRARY, MEASUREMENT_LIBRARY_KEYS, CUSTOM_FIELD_KEY_RE, isCustomValueKey } from './measurementLibrary';

/**
 * A shop's measurement template (seen-measurement-templates-task.md, phase 1).
 *
 * public.tenant_measurement_fields holds what the shop changed, one row per
 * field it touched. resolveMeasurementTemplate turns those rows into the one
 * list every screen reads -- the three views, the order, printing and the
 * customer's link. No row at all = MEASUREMENT_FIELDS (or the women's) as it
 * is today: the same keys, numbers, columns and tiers.
 *
 * Values: a built-in key (and the old `hips`) stays at the top of the
 * customer's measurements; the library's and the shop's own go in
 * measurements.custom by key. Notes: fieldNotes by the same key.
 */
export type TemplateView = 'data' | 'figure' | 'data_drawing';
export const TEMPLATE_VIEWS: readonly TemplateView[] = ['data', 'figure', 'data_drawing'];

/** A row of public.tenant_measurement_fields, as read. */
export interface TemplateRow {
  field_key: string;
  kind: 'builtin' | 'library' | 'custom';
  label_ar: string | null;
  label_en: string | null;
  label_ur: string | null;
  sort: number;
  tier: 'basic' | 'advanced';
  column_side: 'start' | 'end';
  required: boolean;
  hidden: boolean;
  customer_visible: boolean;
  archived: boolean;
  zone: string | null;
  max_cm: number;
}

export interface TemplateField {
  key: string;
  kind: 'builtin' | 'library' | 'custom';
  /** Where its value lives: the top of measurements, or measurements.custom. */
  storage: 'top' | 'custom';
  /** The i18n key of its name (built-in and library). */
  labelKey?: string;
  /** Its names, for the shop's own. */
  labels?: { ar: string; en: string | null; ur: string | null };
  /**
   * Always 'basic' once resolved: a measurement is shown or it is off, no third
   * state behind a button (seen-measurements-default-view-fields-style-on-order-task.md,
   * phase 3). The built-in tier only decides which start off.
   */
  tier: 'basic' | 'advanced';
  column: 'start' | 'end';
  /** Its number on screen, in the shop's order; 0 when hidden or archived (not entered). */
  slot: number;
  maxCm: number;
  required: boolean;
  hidden: boolean;
  customerVisible: boolean;
  archived: boolean;
  /** The thobe drawing's zone it lights, if any. */
  zone: MeasurementZone | null;
  /** Its number on the thobe drawing (400x800), if it has a place there. */
  at: { x: number; y: number } | null;
}

const THOBE_ZONES = new Set<string>(MEASUREMENT_FIELDS.map((f) => f.zone));

/** The built-in fields of a set, as template fields (today's numbers). */
function builtinFields(setKey: MeasurementSetKey): TemplateField[] {
  const fields = setKey === 'womens' ? WOMENS_MEASUREMENT_FIELDS : MEASUREMENT_FIELDS;
  return fields.map((f) => ({
    key: f.key,
    kind: 'builtin' as const,
    storage: 'top' as const,
    labelKey: measurementLabelKey(f.key, setKey),
    tier: f.tier,
    column: f.column,
    slot: f.slot,
    maxCm: f.maxCm,
    required: false,
    // The nine basic ones on, the seven advanced ones off until the shop turns one on
    // (seen-measurements-default-view-fields-style-on-order-task.md, questions 3 and 4).
    hidden: f.tier === 'advanced',
    // Question 8: the link shows what is shown.
    customerVisible: f.tier === 'basic',
    archived: false,
    zone: 'zone' in f ? (f as { zone: MeasurementZone }).zone : null,
    at: null,
  }));
}

/** The shop's measurement list, in its order, with today's list when it changed nothing. */
export function resolveMeasurementTemplate(rows: readonly TemplateRow[] | null | undefined, setKey: MeasurementSetKey): TemplateField[] {
  const base = builtinFields(setKey);
  if (!rows || rows.length === 0) return numbered(base.map((field) => ({ field, order: field.slot })));

  const byKey = new Map(rows.map((r) => [r.field_key, r]));
  const fields: { field: TemplateField; order: number }[] = base.map((f) => {
    const r = byKey.get(f.key);
    if (!r) return { field: f, order: f.slot };
    return {
      order: r.sort,
      field: {
        ...f, tier: r.tier, column: r.column_side, required: r.required, hidden: r.hidden, customerVisible: r.customer_visible,
        maxCm: Math.min(f.maxCm, Number(r.max_cm) || f.maxCm),
      },
    };
  });

  for (const r of rows) {
    if (r.kind === 'builtin' || base.some((f) => f.key === r.field_key)) continue;
    const common = {
      tier: r.tier, column: r.column_side, slot: 0, required: r.required, hidden: r.hidden,
      customerVisible: r.customer_visible, archived: r.archived,
    };
    if (r.kind === 'library') {
      // The library is the thobe sheet's; a key it no longer has is skipped.
      const lib = setKey === 'thobe' ? MEASUREMENT_LIBRARY.find((m) => m.key === r.field_key) : undefined;
      if (!lib) continue;
      fields.push({
        order: r.sort,
        field: {
          ...common, key: lib.key, kind: 'library', storage: lib.storage,
          labelKey: lib.key === 'hips' ? measurementLabelKey('hips') : `measurements.library.${lib.key}`,
          maxCm: Math.min(lib.maxCm, Number(r.max_cm) || lib.maxCm), zone: lib.zone, at: lib.at,
        },
      });
    } else {
      if (!r.label_ar || !CUSTOM_FIELD_KEY_RE.test(r.field_key)) continue;
      const zone = r.zone && THOBE_ZONES.has(r.zone) && setKey === 'thobe' ? (r.zone as MeasurementZone) : null;
      fields.push({
        order: r.sort,
        field: {
          ...common, key: r.field_key, kind: 'custom', storage: 'custom',
          labels: { ar: r.label_ar, en: r.label_en, ur: r.label_ur },
          maxCm: Number(r.max_cm) || 200, zone, at: null,
        },
      });
    }
  }

  return numbered(fields);
}

/** In the shop's order, numbered on screen (hidden and archived: 0), every one shown alike. */
function numbered(fields: { field: TemplateField; order: number }[]): TemplateField[] {
  fields.sort((a, b) => a.order - b.order);
  let slot = 0;
  return fields.map(({ field }) => ({ ...field, tier: 'basic' as const, slot: field.hidden || field.archived ? 0 : ++slot }));
}

/** The fields entered on screen (not hidden, not archived), in the shop's order. */
export const enteredFields = (template: readonly TemplateField[]) => template.filter((f) => f.slot > 0);

/** A field's name in a language: the shop's own names, or the i18n key through t. */
export function fieldLabel(field: TemplateField, t: (key: string) => string, lang: string = 'ar'): string {
  if (field.labels) {
    const l = lang.slice(0, 2);
    return (l === 'en' && field.labels.en) || (l === 'ur' && field.labels.ur) || field.labels.ar;
  }
  return t(field.labelKey || field.key);
}

type MeasurementsLike = Record<string, unknown> & { custom?: Record<string, unknown> };

/** A field's stored value in cm (0 when none). */
export function fieldValue(values: unknown, field: Pick<TemplateField, 'key' | 'storage'>): number {
  const source = (values && typeof values === 'object' ? values : {}) as MeasurementsLike;
  const raw = field.storage === 'custom' ? source.custom?.[field.key] : source[field.key];
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** The measurements with one field's value set (cm); 0 removes it. Nothing else changes. */
export function withFieldValue<T extends object>(values: T, field: Pick<TemplateField, 'key' | 'storage'>, cm: number): T {
  const next = { ...(values as MeasurementsLike) };
  if (field.storage === 'top') {
    if (cm > 0) next[field.key] = cm; else delete next[field.key];
    return next as T;
  }
  const custom = { ...(next.custom && typeof next.custom === 'object' ? next.custom : {}) };
  if (cm > 0) custom[field.key] = cm; else delete custom[field.key];
  if (Object.keys(custom).length) next.custom = custom; else delete next.custom;
  return next as T;
}

/** A new key for a shop's own measurement (c_ and 6 letters or digits). */
export function newCustomFieldKey(): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let out = 'c_';
  for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

/** Whether a measurements key is stored in measurements.custom (a library or own key). */
export const isStoredInCustom = (key: string) => isCustomValueKey(key);

/**
 * The required measurements (entered, not hidden) with no value: saving stops
 * and names them (seen-measurement-templates-task.md, phase 2, item 7). A shop
 * that changed nothing requires nothing, as today.
 */
export function missingRequired(template: readonly TemplateField[], values: unknown): TemplateField[] {
  return template.filter((f) => f.slot > 0 && f.required && fieldValue(values, f) <= 0);
}
