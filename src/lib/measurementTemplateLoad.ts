import { supabase } from './supabase/client';
import type { MeasurementSetKey } from '../constants/measurementFields';
import { resolveMeasurementTemplate, TEMPLATE_VIEWS, type TemplateRow, type TemplateView } from '../constants/measurementTemplate';
import { setActiveMeasurementTemplate } from '../constants/activeMeasurementTemplate';

/**
 * Reading the shop's measurement template (seen-measurement-templates-task.md):
 * its rows and view settings. Shared by useMeasurementTemplate and the
 * vertical config provider (which loads it with the shop, for the display
 * helpers) -- apart from both so neither imports the other.
 */
export const TEMPLATE_COLUMNS = 'field_key, kind, label_ar, label_en, label_ur, sort, tier, column_side, required, hidden, customer_visible, archived, zone, max_cm';

export const measurementTemplateQueryKey = (tenantId: string | null | undefined, setKey: string) => ['measurement-template', tenantId ?? '', setKey];

/** Publish the shop's list to the display helpers (unset when it changed nothing). */
export function publishActiveTemplate(setKey: MeasurementSetKey, rows: readonly TemplateRow[]) {
  setActiveMeasurementTemplate(setKey, rows.length ? resolveMeasurementTemplate(rows, setKey) : undefined);
}

export async function loadMeasurementTemplate(tenantId: string, setKey: MeasurementSetKey) {
  const [fields, settings] = await Promise.all([
    supabase.from('tenant_measurement_fields').select(TEMPLATE_COLUMNS).eq('tenant_id', tenantId).eq('set_key', setKey),
    supabase.from('tenant_measurement_settings').select('default_view, enabled_views, sheet_language').eq('tenant_id', tenantId).maybeSingle(),
  ]);
  if (fields.error) throw fields.error;
  const s = settings.data as { default_view?: TemplateView; enabled_views?: TemplateView[]; sheet_language?: 'en' | 'ur' } | null;
  const enabledViews = (s?.enabled_views || []).filter((v) => TEMPLATE_VIEWS.includes(v));
  return {
    rows: (fields.data || []) as TemplateRow[],
    settings: {
      defaultView: s?.default_view && TEMPLATE_VIEWS.includes(s.default_view) ? s.default_view : 'data_drawing',
      enabledViews: enabledViews.length ? enabledViews : [...TEMPLATE_VIEWS],
      sheetLanguage: s?.sheet_language === 'ur' ? 'ur' : 'en',
    } as { defaultView: TemplateView; enabledViews: TemplateView[]; sheetLanguage: 'en' | 'ur' },
  };
}

