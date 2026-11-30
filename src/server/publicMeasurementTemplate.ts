import { resolveMeasurementTemplate, type TemplateField, type TemplateRow } from '../constants/measurementTemplate.ts';
import type { MeasurementSetKey } from '../constants/measurementFields.ts';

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
