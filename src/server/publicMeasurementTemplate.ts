import { resolveMeasurementTemplate, type TemplateField, type TemplateRow } from '../constants/measurementTemplate.ts';
import type { MeasurementSetKey } from '../constants/measurementFields.ts';
import { STYLE_GROUPS, STYLE_OPTION_COLUMNS, type StyleOptionRow } from '../constants/styleOptions.ts';
import { validateMeasurementsPayload, type ValidateMeasurementsResult } from './validateMeasurementsPayload.ts';

/**
 * The customer's own measurements link and the shop's template
 * (seen-measurement-templates-task.md, phase 1, question 8): the link shows
 * the measurements marked «تظهر للعميل» -- the basic nine by default -- and
 * accepts, in measurements.custom, only those.
 */
export function publicTemplate(rows: readonly TemplateRow[] | null | undefined, setKey: MeasurementSetKey): TemplateField[] {
  return resolveMeasurementTemplate(rows, setKey).filter((f) => f.slot > 0 && f.customerVisible);
}

/** The keys the link may send in measurements.custom. */
export function publicCustomKeys(fields: readonly TemplateField[]): Set<string> {
  return new Set(fields.filter((f) => f.storage === 'custom').map((f) => f.key));
}

/** A customer's stored measurements as their link may see them: without the staff notes, nor a custom value it does not show. */
export function publicMeasurementsView(measurements: unknown, fields: readonly TemplateField[]): Record<string, unknown> {
  if (!measurements || typeof measurements !== 'object' || Array.isArray(measurements)) return {};
  const { fieldNotes: _notes, custom, ...rest } = measurements as Record<string, unknown>;
  void _notes;
  const shown = publicCustomKeys(fields);
  const visible = custom && typeof custom === 'object'
    ? Object.fromEntries(Object.entries(custom as Record<string, unknown>).filter(([k]) => shown.has(k)))
    : {};
  return Object.keys(visible).length ? { ...rest, custom: visible } : rest;
}

/** The template's fields as the link's page needs them (no internal flags). */
export const publicTemplateView = (fields: readonly TemplateField[]) =>
  fields.map(({ key, storage, labelKey, labels, tier, column, slot, maxCm, required }) => ({ key, storage, labelKey, labels, tier, column, slot, maxCm, required }));

/** The shop's measurement template for its customer's link (seen-measurement-templates-task.md). */
const TEMPLATE_COLUMNS = 'field_key, kind, label_ar, label_en, label_ur, sort, tier, column_side, required, hidden, customer_visible, archived, zone, max_cm';
export async function linkTemplate(supabaseAdmin: any, tenantId: string, measurementSet: string) {
  const setKey = measurementSet === 'womens' ? 'womens' : 'thobe';
  const { data: rows } = await supabaseAdmin.from('tenant_measurement_fields').select(TEMPLATE_COLUMNS).eq('tenant_id', tenantId).eq('set_key', setKey);
  return publicTemplate(rows || [], setKey);
}
export async function linkMeasurementSet(supabaseAdmin: any, vertical: string | null | undefined): Promise<string> {
  const { data: verticalRow } = await supabaseAdmin.from('verticals').select('capabilities').eq('key', vertical || 'mens_tailoring').maybeSingle();
  return (verticalRow?.capabilities as { body_measurements?: string | null } | null)?.body_measurements ?? 'thobe';
}

/**
 * The shop's tailoring options for its customer's link (seen-measurement-templates-task.md,
 * phase 5): the option columns only, rows of a known group and well-formed key.
 */
export function publicStyleOptions(rows: readonly Record<string, unknown>[] | null | undefined): StyleOptionRow[] {
  const groups = new Set<string>(STYLE_GROUPS.map((g) => g.key));
  return (rows || [])
    .filter((r) => groups.has(String(r.group_key)) && /^[a-z][a-z0-9_]{1,23}$/.test(String(r.option_key)))
    .map((r) => ({
      group_key: String(r.group_key), option_key: String(r.option_key), kind: r.kind === 'custom' ? 'custom' : 'builtin',
      label_ar: (r.label_ar as string | null) ?? null, label_en: (r.label_en as string | null) ?? null, label_ur: (r.label_ur as string | null) ?? null,
      image_url: typeof r.image_url === 'string' && r.image_url.startsWith('https://') ? r.image_url : null,
      sort: Number(r.sort) || 0, hidden: r.hidden === true,
    }));
}
export async function linkStyleOptions(supabaseAdmin: any, tenantId: string): Promise<StyleOptionRow[]> {
  const { data } = await supabaseAdmin.from('tenant_style_options').select(STYLE_OPTION_COLUMNS).eq('tenant_id', tenantId);
  return publicStyleOptions(data);
}

/**
 * The groups the shop hid (seen-splash-pickers-style-groups-google-signup-task.md,
 * phase 4): the link doesn't offer them, and ignores a value sent for one.
 */
export function publicHiddenStyleGroups(rows: readonly Record<string, unknown>[] | null | undefined): string[] {
  const groups = new Set<string>(STYLE_GROUPS.map((g) => g.key));
  return (rows || []).filter((r) => r.hidden === true && groups.has(String(r.group_key))).map((r) => String(r.group_key));
}
export async function linkHiddenStyleGroups(supabaseAdmin: any, tenantId: string): Promise<string[]> {
  const { data } = await supabaseAdmin.from('tenant_style_groups').select('group_key, hidden').eq('tenant_id', tenantId).eq('hidden', true);
  return publicHiddenStyleGroups(data);
}

/**
 * The link's save replaces the customer's measurements: a value they had in a
 * group the shop hid is put back, so nothing is erased.
 */
export function keepHiddenStyleValues<T extends object>(value: T, stored: Record<string, unknown> | null | undefined, hidden: readonly string[]): T {
  const out: Record<string, unknown> = { ...(value as Record<string, unknown>) };
  for (const key of hidden) {
    if (stored && stored[key] !== undefined && stored[key] !== null) out[key] = stored[key];
  }
  return out as T;
}

/**
 * The link's save, checked (moved out of routes/public.ts): against the
 * shop's template -- in `custom`, only the measurements its link shows
 * (seen-measurement-templates-task.md) -- a value in a group the shop hid
 * ignored, not refused, and the one the customer had kept.
 */
export async function linkMeasurementsToSave(
  supabaseAdmin: any,
  customer: { tenant_id: string; measurements?: Record<string, unknown> | null; tenant?: { vertical?: string | null } | null },
  payload: unknown,
): Promise<ValidateMeasurementsResult> {
  const [templateFields, hidden] = await Promise.all([
    linkTemplate(supabaseAdmin, customer.tenant_id, await linkMeasurementSet(supabaseAdmin, customer.tenant?.vertical)),
    linkHiddenStyleGroups(supabaseAdmin, customer.tenant_id),
  ]);
  const result = validateMeasurementsPayload(payload, { customKeys: publicCustomKeys(templateFields), hiddenStyleGroups: new Set(hidden) });
  if (result.ok) result.value = keepHiddenStyleValues(result.value, customer.measurements, hidden);
  return result;
}
