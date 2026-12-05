// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { resolveStyleOptions } from '../../constants/styleOptions';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o?.name !== undefined ? `${k}:${o.name}` : k), i18n: { language: 'ar', dir: () => 'rtl' } }),
}));
const upsert = vi.fn(async (..._args: unknown[]) => ({ error: null }));
vi.mock('../../lib/supabase/client', () => ({ supabase: { from: () => ({ upsert }) } }));
const reload = vi.fn(async () => undefined);
vi.mock('../../hooks/useStyleOptions', () => ({ useStyleOptions: () => ({ groups: resolveStyleOptions([]), rows: [], reload }) }));

import StyleOptionsSetting from './StyleOptionsSetting';

// seen-measurement-templates-task.md, phase 5: the shop orders and hides its
// tailoring options and adds its own; the enum groups take none of its own.
beforeEach(() => { upsert.mockClear(); reload.mockClear(); });
afterEach(cleanup);
const T = 'ad100000-0000-4000-8000-000000000001';

describe('StyleOptionsSetting', () => {
  it('moving an option up saves the group in its new order', async () => {
    render(<StyleOptionsSetting tenantId={T} canEdit />);
    fireEvent.click(screen.getByRole('button', { name: 'settings_page.style_options.up:measurements.style.collarType.mandarin' }));
    await waitFor(() => expect(upsert).toHaveBeenCalledTimes(1));
    const rows = upsert.mock.calls[0][0] as { option_key: string; sort: number }[];
    expect(rows.map((r) => [r.option_key, r.sort])).toEqual([['mandarin', 0], ['classic', 10], ['mandarin2', 20]]);
    expect(reload).toHaveBeenCalled();
  });
  it('hiding an option saves it hidden', async () => {
    render(<StyleOptionsSetting tenantId={T} canEdit />);
    fireEvent.click(screen.getByRole('button', { name: 'settings_page.style_options.hide:measurements.style.collarType.classic' }));
    await waitFor(() => expect(upsert).toHaveBeenCalledTimes(1));
    expect((upsert.mock.calls[0][0] as { option_key: string; hidden: boolean }[]).find((r) => r.option_key === 'classic')!.hidden).toBe(true);
  });
  it('a database enum group offers no option of the shop\'s own', () => {
    render(<StyleOptionsSetting tenantId={T} canEdit />);
    expect(screen.getByRole('button', { name: 'settings_page.style_options.add' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('settings_page.style_options.group'), { target: { value: 'closureType' } });
    expect(screen.queryByRole('button', { name: 'settings_page.style_options.add' })).toBeNull();
  });
  it('without the settings permission nothing can change', () => {
    render(<StyleOptionsSetting tenantId={T} canEdit={false} />);
    expect((screen.getByRole('button', { name: 'settings_page.style_options.hide:measurements.style.collarType.classic' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByRole('button', { name: 'settings_page.style_options.add' })).toBeNull();
  });
});
