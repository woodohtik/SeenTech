import { useContext } from 'react';
import { QueryClient, QueryClientContext, useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase/client';
import { useVerticalConfig } from './useVerticalConfig';
import type { MeasurementSetKey } from '../constants/measurementFields';
import { resolveMeasurementTemplate, TEMPLATE_VIEWS, type TemplateField, type TemplateRow, type TemplateView } from '../constants/measurementTemplate';

/**
 * The shop's measurement template and views (seen-measurement-templates-task.md):
 * read once per shop and set, shared by every screen that shows measurements.
 * Outside a shop (the customer's own link) nothing is read: the caller passes
 * the template the link received.
 */
export interface MeasurementViewSettings {
  defaultView: TemplateView;
  enabledViews: TemplateView[];
  sheetLanguage: 'en' | 'ur';
}

export const DEFAULT_VIEW_SETTINGS: MeasurementViewSettings = {
  // Question 2: «بيانات ورسم» -- today's screen.
  defaultView: 'data_drawing',
  enabledViews: [...TEMPLATE_VIEWS],
  sheetLanguage: 'en',
};

export const TEMPLATE_COLUMNS = 'field_key, kind, label_ar, label_en, label_ur, sort, tier, column_side, required, hidden, customer_visible, archived, zone, max_cm';

export const measurementTemplateQueryKey = (tenantId: string | null | undefined, setKey: string) => ['measurement-template', tenantId ?? '', setKey];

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
      defaultView: s?.default_view && TEMPLATE_VIEWS.includes(s.default_view) ? s.default_view : DEFAULT_VIEW_SETTINGS.defaultView,
      enabledViews: enabledViews.length ? enabledViews : DEFAULT_VIEW_SETTINGS.enabledViews,
      sheetLanguage: s?.sheet_language === 'ur' ? 'ur' : 'en',
    } as MeasurementViewSettings,
  };
}

/** For a page outside the app's provider (nothing is read there: no shop). */
const STANDALONE_CLIENT = new QueryClient();

export function useMeasurementTemplate(setKey: MeasurementSetKey, given?: TemplateField[]) {
  const { tenantId } = useVerticalConfig();
  const client = useContext(QueryClientContext);
  const enabled = !!tenantId && !given;
  const query = useQuery({
    queryKey: measurementTemplateQueryKey(tenantId, setKey),
    queryFn: () => loadMeasurementTemplate(tenantId!, setKey),
    enabled,
    staleTime: 60_000,
  }, client ?? STANDALONE_CLIENT);
  const template = given ?? resolveMeasurementTemplate(query.data?.rows, setKey);
  return {
    template,
    rows: query.data?.rows ?? [],
    settings: query.data?.settings ?? DEFAULT_VIEW_SETTINGS,
    loading: enabled && query.isLoading,
    reload: query.refetch,
  };
}
