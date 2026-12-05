// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { resolveStyleOptions, type StyleGroupRow } from '../../constants/styleOptions';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o?.name !== undefined ? `${k}:${o.name}` : k), i18n: { language: 'ar', dir: () => 'rtl' } }),
}));
const upsert = vi.fn(async (..._args: unknown[]) => ({ error: null as unknown }));
const from = vi.fn((_table: string) => ({ upsert }));
vi.mock('../../lib/supabase/client', () => ({ supabase: { from: (t: string) => from(t) } }));
let groupRows: StyleGroupRow[] = [];
const reload = vi.fn(async () => undefined);
vi.mock('../../hooks/useStyleOptions', () => ({ useStyleOptions: () => ({ groups: resolveStyleOptions([], groupRows), rows: [], reload }) }));

import StyleOptionsSetting from './StyleOptionsSetting';

// seen-splash-pickers-style-groups-google-signup-task.md, phase 4: the shop
// hides a whole group and shows it again, from «خيارات التفصيل».
beforeEach(() => { upsert.mockClear(); from.mockClear(); reload.mockClear(); groupRows = []; upsert.mockImplementation(async () => ({ error: null })); });
afterEach(cleanup);
const T = 'ad100000-0000-4000-8000-000000000001';
const toggle = () => screen.getByRole('switch', { name: 'settings_page.style_options.group_shown' });

describe('a whole style group, shown or hidden', () => {
  it('the switch is on for a shown group; turning it off saves the group hidden at once', async () => {
    render(<StyleOptionsSetting tenantId={T} canEdit />);
    expect(toggle().getAttribute('aria-checked')).toBe('true');
    fireEvent.click(toggle());
    await waitFor(() => expect(upsert).toHaveBeenCalledTimes(1));
    expect(from).toHaveBeenCalledWith('tenant_style_groups');
    expect(upsert.mock.calls[0][0]).toEqual({ tenant_id: T, group_key: 'collarType', hidden: true });
    expect(upsert.mock.calls[0][1]).toEqual({ onConflict: 'tenant_id,group_key' });
    expect(reload).toHaveBeenCalled();
  });

  it('a hidden group: «(مخفية)» in the list of groups, its options faded under a line saying so, and the switch shows it again', async () => {
    groupRows = [{ group_key: 'collarType', hidden: true }];
    render(<StyleOptionsSetting tenantId={T} canEdit />);
    const option = screen.getByRole('option', { name: /measurements.style_group.collarType/ });
    expect(option.textContent).toContain('settings_page.style_options.group_hidden_suffix');
    expect(screen.getByText('settings_page.style_options.group_hidden_note')).toBeTruthy();
    expect(screen.getByRole('list').className).toContain('opacity-60');
    // Its options can still be edited.
    expect((screen.getByRole('button', { name: 'settings_page.style_options.hide:measurements.style.collarType.classic' }) as HTMLButtonElement).disabled).toBe(false);
    expect(toggle().getAttribute('aria-checked')).toBe('false');
    fireEvent.click(toggle());
    await waitFor(() => expect(upsert).toHaveBeenCalledTimes(1));
    expect(upsert.mock.calls[0][0]).toMatchObject({ group_key: 'collarType', hidden: false });
  });

  it('a failed save says so', async () => {
    upsert.mockImplementation(async () => ({ error: { message: 'x' } }));
    render(<StyleOptionsSetting tenantId={T} canEdit />);
    fireEvent.click(toggle());
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toBe('settings_page.style_options.save_failed');
    expect(reload).not.toHaveBeenCalled();
  });

  it('without the settings permission the switch cannot change', () => {
    render(<StyleOptionsSetting tenantId={T} canEdit={false} />);
    expect((toggle() as HTMLButtonElement).disabled).toBe(true);
  });
});
