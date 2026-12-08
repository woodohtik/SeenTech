// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

// seen-remove-pos-mens-tailoring-task.md, phase 5 item 1: «بيع المنتجات الجاهزة (نقطة البيع)»,
// the owner's option in the settings.
const state = vi.hoisted(() => ({
  role: 'owner' as string,
  config: { modules: ['orders', 'inventory', 'invoicing', 'customers'] as string[], isLegacyVertical: true, loading: false },
  answer: { data: { pos: true, changed: true } as unknown, error: null as unknown },
  calls: [] as Array<[string, unknown]>,
  confirm: true,
}));
const forgetTenantRow = vi.hoisted(() => vi.fn());
const announce = vi.hoisted(() => vi.fn());
const toast = vi.hoisted(() => ({ success: vi.fn(), handleError: vi.fn() }));
const confirm = vi.hoisted(() => vi.fn());

vi.mock('../../lib/supabase/client', () => ({ supabase: { rpc: async (fn: string, args: unknown) => { state.calls.push([fn, args]); return state.answer; } } }));
vi.mock('../../lib/tenantRow', () => ({ forgetTenantRow }));
vi.mock('../../hooks/useVerticalConfig', () => ({ useVerticalConfig: () => state.config, announceVerticalConfigChanged: announce }));
vi.mock('../../contexts/StaffContext', () => ({ useStaff: () => ({ currentStaff: { id: 's1', role: state.role } }) }));
vi.mock('../../contexts/ToastContext', () => ({ useToast: () => toast }));
vi.mock('../../contexts/ConfirmContext', () => ({ useConfirm: () => ({ confirm }) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));

import { PosModuleSetting } from './PosModuleSetting';

const NO_POS = ['orders', 'inventory', 'invoicing', 'customers'];
const ALL = ['pos', ...NO_POS];
afterEach(() => {
  cleanup();
  state.role = 'owner';
  state.config = { modules: NO_POS, isLegacyVertical: true, loading: false };
  state.answer = { data: { pos: true, changed: true }, error: null };
  state.calls = [];
  forgetTenantRow.mockClear(); announce.mockClear(); toast.success.mockClear(); toast.handleError.mockClear(); confirm.mockReset();
});
const box = () => document.querySelector('[data-pos-module]');

describe('who sees the option', () => {
  it('the owner of a men\'s tailoring shop, with its name', () => {
    render(<PosModuleSetting tenantId="t1" />);
    expect(box()?.getAttribute('data-pos-module')).toBe('off');
    expect(screen.getByRole('heading', { name: 'settings_page.pos_module.title' })).toBeTruthy();
    expect(screen.getByText('settings_page.pos_module.desc_off')).toBeTruthy();
  });

  it('nobody else: not the manager, not the cashier', () => {
    for (const role of ['admin', 'manager', 'branch_manager', 'cashier', 'accountant', 'tailor']) {
      state.role = role;
      render(<PosModuleSetting tenantId="t1" />);
      expect(box(), role).toBeNull();
      cleanup();
    }
  });

  it('not in another activity: a fabric store sells from the selling screen, as before', () => {
    state.config = { modules: ALL, isLegacyVertical: false, loading: false };
    render(<PosModuleSetting tenantId="t1" />);
    expect(box()).toBeNull();
  });

  it('not before the shop is known', () => {
    state.config = { modules: [], isLegacyVertical: true, loading: true };
    render(<PosModuleSetting tenantId="t1" />);
    expect(box()).toBeNull();
  });
});

describe('turning it on', () => {
  it('asks the database, then every screen reads the shop again', async () => {
    render(<PosModuleSetting tenantId="t1" />);
    fireEvent.click(screen.getByRole('button', { name: 'settings_page.pos_module.turn_on' }));
    await waitFor(() => expect(announce).toHaveBeenCalledTimes(1));
    expect(state.calls).toEqual([['set_pos_module', { p_on: true }]]);
    expect(forgetTenantRow).toHaveBeenCalledWith('t1');
    expect(toast.success).toHaveBeenCalledWith('settings_page.pos_module.saved_on');
    expect(confirm).not.toHaveBeenCalled();
  });

  it('refused by the database: the refusal is shown, and nothing is re-read', async () => {
    state.answer = { data: null, error: { message: 'تفعيل نقطة البيع وإيقافها لصاحب المحل فقط', code: '42501' } };
    render(<PosModuleSetting tenantId="t1" />);
    fireEvent.click(screen.getByRole('button', { name: 'settings_page.pos_module.turn_on' }));
    await waitFor(() => expect(toast.handleError).toHaveBeenCalledTimes(1));
    expect(toast.handleError).toHaveBeenCalledWith(state.answer.error);
    expect(screen.getByRole('button', { name: 'settings_page.pos_module.turn_on' }).hasAttribute('disabled')).toBe(false);
    expect(announce).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
  });
});

describe('turning it off', () => {
  it('asks first, and says nothing is deleted', async () => {
    state.config = { modules: ALL, isLegacyVertical: true, loading: false };
    state.answer = { data: { pos: false, changed: true }, error: null };
    confirm.mockResolvedValue(true);
    render(<PosModuleSetting tenantId="t1" />);
    expect(box()?.getAttribute('data-pos-module')).toBe('on');
    expect(screen.getByText('settings_page.pos_module.desc_on')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'settings_page.pos_module.turn_off' }));
    await waitFor(() => expect(announce).toHaveBeenCalledTimes(1));
    expect(confirm).toHaveBeenCalledWith(expect.objectContaining({ description: 'settings_page.pos_module.confirm_off' }));
    expect(state.calls).toEqual([['set_pos_module', { p_on: false }]]);
    expect(toast.success).toHaveBeenCalledWith('settings_page.pos_module.saved_off');
  });

  it('not confirmed: nothing is asked of the database', async () => {
    state.config = { modules: ALL, isLegacyVertical: true, loading: false };
    confirm.mockResolvedValue(false);
    render(<PosModuleSetting tenantId="t1" />);
    fireEvent.click(screen.getByRole('button', { name: 'settings_page.pos_module.turn_off' }));
    await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
    expect(state.calls).toEqual([]);
  });
});

describe('the texts', () => {
  it('the option is named as the task names it, in the three languages', async () => {
    const { readFileSync } = await import('node:fs');
    const read = (lang: string) => JSON.parse(readFileSync(`src/i18n/locales/${lang}.json`, 'utf8')).settings_page.pos_module;
    expect(read('ar').title).toBe('بيع المنتجات الجاهزة (نقطة البيع)');
    for (const lang of ['ar', 'en', 'ur']) {
      expect(Object.keys(read(lang)).sort(), lang).toEqual(['confirm_off', 'desc_off', 'desc_on', 'saved_off', 'saved_on', 'title', 'turn_off', 'turn_on']);
      for (const value of Object.values(read(lang))) expect(String(value).length, lang).toBeGreaterThan(3);
    }
  });

  it('it sits in the shop\'s settings, and the selling screen\'s own setting hides with the screen', async () => {
    const { readFileSync } = await import('node:fs');
    const tab = readFileSync('src/components/settings/tabs/SettingsProfileTab.tsx', 'utf8');
    expect(tab).toContain('<PosModuleSetting tenantId={tenantId} />');
    expect(tab).toContain('verticalCapabilities.sells_by_length && posOn &&');
  });
});
