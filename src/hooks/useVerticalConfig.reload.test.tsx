// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';

// seen-remove-pos-mens-tailoring-task.md, phase 5 item 1: the owner turns the selling screen on
// or off; the menu and every screen read the shop's modules again, with no reload of the page.
const shop = vi.hoisted(() => ({ modules: ['orders', 'inventory', 'invoicing', 'customers'] as string[], reads: 0 }));
vi.mock('../services/verticalService', async () => {
  const actual = await vi.importActual<typeof import('../services/verticalService')>('../services/verticalService');
  return {
    ...actual,
    getTenantVertical: async () => { shop.reads += 1; return { vertical: 'mens_tailoring', modules: shop.modules }; },
    getVertical: async () => null,
    getWorkflowStages: async () => [],
    getFieldSchemas: async () => [],
    getInventoryCategories: async () => [],
  };
});
vi.mock('../lib/supabase/client', () => ({ supabase: {} }));
vi.mock('../lib/offline/lastKnownCache', () => ({ getLastKnown: () => null, saveLastKnown: () => {} }));
vi.mock('../lib/measurementTemplateLoad', () => ({ loadMeasurementTemplate: async () => ({ rows: [] }), publishActiveTemplate: () => {}, measurementTemplateQueryKey: (t: string, s: string) => ['measurement-template', t, s] }));
vi.mock('../lib/styleOptionsLoad', () => ({ loadStyleOptions: async () => [], styleOptionsQueryKey: (t: string) => ['style-options', t] }));

import { VerticalConfigProvider, announceVerticalConfigChanged, useVerticalConfig } from './useVerticalConfig';

afterEach(cleanup);
function Modules() { const { modules, loading } = useVerticalConfig(); return <p data-testid="modules">{loading ? 'loading' : modules.join(',')}</p>; }

it('after the owner changes the modules, the shop is read again', async () => {
  render(<VerticalConfigProvider tenantId="t1"><Modules /></VerticalConfigProvider>);
  await waitFor(() => expect(screen.getByTestId('modules').textContent).toBe('orders,inventory,invoicing,customers'));
  const reads = shop.reads;
  shop.modules = ['pos', 'orders', 'inventory', 'invoicing', 'customers'];
  act(() => { announceVerticalConfigChanged(); });
  await waitFor(() => expect(screen.getByTestId('modules').textContent).toBe('pos,orders,inventory,invoicing,customers'));
  expect(shop.reads).toBeGreaterThan(reads);
});
