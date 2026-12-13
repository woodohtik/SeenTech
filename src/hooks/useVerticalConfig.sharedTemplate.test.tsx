// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// seen-full-live-test-2026-12-13-task.md, س2: the provider read the measurement template and the style options on its
// own, then the screens' hooks read them again (tenant_measurement_fields, _settings, tenant_style_options, _groups twice
// on every open of «الطلبات»). The provider now reads them into the same cache, under the hooks' own keys.
const reads = vi.hoisted(() => ({ template: 0, style: 0 }));
vi.mock('../services/verticalService', async () => {
  const actual = await vi.importActual<typeof import('../services/verticalService')>('../services/verticalService');
  return { ...actual, getTenantVertical: async () => ({ vertical: 'mens_tailoring', modules: ['orders'] }), getVertical: async () => null,
    getWorkflowStages: async () => [], getFieldSchemas: async () => [], getInventoryCategories: async () => [] };
});
vi.mock('../lib/supabase/client', () => ({ supabase: {} }));
vi.mock('../lib/offline/lastKnownCache', () => ({ getLastKnown: () => ({ data: { vertical: 'mens_tailoring', capabilities: { body_measurements: 'thobe' } } }), saveLastKnown: () => {} }));
vi.mock('../lib/measurementTemplateLoad', async () => {
  const actual = await vi.importActual<typeof import('../lib/measurementTemplateLoad')>('../lib/measurementTemplateLoad');
  return { ...actual, loadMeasurementTemplate: async () => { reads.template += 1; return { rows: [], settings: { defaultView: 'data_drawing', enabledViews: ['data_drawing'], sheetLanguage: 'en' } }; }, publishActiveTemplate: () => {} };
});
vi.mock('../lib/styleOptionsLoad', async () => {
  const actual = await vi.importActual<typeof import('../lib/styleOptionsLoad')>('../lib/styleOptionsLoad');
  return { ...actual, loadStyleOptions: async () => { reads.style += 1; return { rows: [], groupRows: [] }; } };
});

import { VerticalConfigProvider } from './useVerticalConfig';
import { useMeasurementTemplate } from './useMeasurementTemplate';
import { useStyleOptions } from './useStyleOptions';

afterEach(cleanup);

function Screen() { useMeasurementTemplate('thobe'); useStyleOptions(); return null; }

it('the template and the style options are read once for the provider and the screens together', async () => {
  const client = new QueryClient();
  render(<QueryClientProvider client={client}><VerticalConfigProvider tenantId="t1"><Screen /></VerticalConfigProvider></QueryClientProvider>);
  await waitFor(() => expect(reads.template).toBeGreaterThan(0));
  await waitFor(() => expect(reads.style).toBeGreaterThan(0));
  await new Promise((r) => setTimeout(r, 50));
  expect(reads).toEqual({ template: 1, style: 1 });
});
