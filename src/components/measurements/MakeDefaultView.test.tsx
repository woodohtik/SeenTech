// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const upsert = vi.fn();
const perms = vi.hoisted(() => ({ edit: true }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('../../lib/supabase/client', () => ({ supabase: { from: () => ({ upsert: (...a: unknown[]) => upsert(...a) }) } }));
vi.mock('../../contexts/StaffContext', () => ({ useStaff: () => ({ currentStaff: { id: 's1' } }) }));
vi.mock('../../hooks/usePermissions', () => ({ usePermissions: () => ({ hasPermission: (k: string) => k === 'settings.edit' && perms.edit }) }));
vi.mock('../../contexts/ToastContext', () => ({ useToast: () => toast }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o?.name ? `${k}:${o.name}` : k) }) }));

import { MakeDefaultView } from './MakeDefaultView';

afterEach(() => { cleanup(); upsert.mockReset(); toast.success.mockReset(); toast.error.mockReset(); perms.edit = true; });

const settings = { defaultView: 'data_drawing' as const, enabledViews: ['data', 'figure', 'data_drawing'] as ('data' | 'figure' | 'data_drawing')[], sheetLanguage: 'en' as const };
const show = (view: 'data' | 'figure' | 'data_drawing') => render(
  <QueryClientProvider client={new QueryClient()}>
    <MakeDefaultView view={view} label="رسومي" tenantId="t1" setKey="thobe" settings={settings} />
  </QueryClientProvider>);

// seen-measurements-default-view-fields-style-on-order-task.md, phase 1 and question 2.
describe('«اجعله الافتراضي»', () => {
  it('on a view that is not the default, it makes it the shop\'s default for every device', async () => {
    upsert.mockResolvedValue({ error: null });
    show('figure');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'measurements.make_default_view' })); });
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ tenant_id: 't1', default_view: 'figure', enabled_views: settings.enabledViews, sheet_language: 'en' }));
    expect(toast.success).toHaveBeenCalledWith('measurements.default_view_saved:رسومي');
  });

  it('a failed save says so, and claims nothing', async () => {
    upsert.mockResolvedValue({ error: { message: 'x' } });
    show('figure');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'measurements.make_default_view' })); });
    expect(toast.error).toHaveBeenCalledWith('measurements.default_view_failed');
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('not on the default view itself, and not without the settings permission', () => {
    show('data_drawing');
    expect(screen.queryByRole('button')).toBeNull();
    cleanup();
    perms.edit = false;
    show('figure');
    expect(screen.queryByRole('button')).toBeNull();
  });
});
