import { useContext, useEffect } from 'react';
import { QueryClient, QueryClientContext, useQuery } from '@tanstack/react-query';
import { loadMeasurementTemplate, measurementTemplateQueryKey, publishActiveTemplate } from '../lib/measurementTemplateLoad';
import { useVerticalConfig } from './useVerticalConfig';
import type { MeasurementSetKey } from '../constants/measurementFields';
import { resolveMeasurementTemplate, TEMPLATE_VIEWS, type TemplateField, type TemplateView } from '../constants/measurementTemplate';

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
  // seen-order-inline-customer-task.md, item 4: «رسومي» (it was «بيانات ورسم»).
  defaultView: 'figure',
  enabledViews: [...TEMPLATE_VIEWS],
  sheetLanguage: 'en',
};

export { loadMeasurementTemplate, measurementTemplateQueryKey, TEMPLATE_COLUMNS } from '../lib/measurementTemplateLoad';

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
  // The plain display helpers read the shop's list too (measurementRows).
  useEffect(() => { if (query.data) publishActiveTemplate(setKey, query.data.rows); }, [query.data, setKey]);
  return {
    template,
    rows: query.data?.rows ?? [],
    settings: query.data?.settings ?? DEFAULT_VIEW_SETTINGS,
    loading: enabled && query.isLoading,
    reload: query.refetch,
  };
}
