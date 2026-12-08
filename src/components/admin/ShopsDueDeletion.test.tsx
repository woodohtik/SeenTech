// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

// seen-legal-final-decisions-2026-12-07.md, phase 2 item 2: no shop's data is
// deleted by itself. The founder sees who is due, and confirms each deletion.
const state = vi.hoisted(() => ({
  rows: [] as Array<Record<string, unknown>>,
  rpc: vi.fn(),
  exportTenantData: vi.fn(async () => {}),
}));
vi.mock('../../lib/supabase/client', () => ({ supabase: { rpc: state.rpc } }));
vi.mock('../../services/tenantExportService', () => ({ exportTenantData: state.exportTenantData }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ i18n: { language: 'ar' } }) }));
vi.mock('../../lib/direction', () => ({ localeOf: () => 'en-GB' }));

import ShopsDueDeletion, { nextStep } from './ShopsDueDeletion';

const shop = (over: Record<string, unknown> = {}) => ({
  tenant_id: 't1', name: 'Test Shop', owner_email: 'owner@example.invalid', subscription_status: 'locked', was_trial: false,
  locked_at: '2026-08-01T00:00:00Z', data_kept_until: '2026-10-30T00:00:00Z', delete_by: '2026-11-29T00:00:00Z',
  is_due: true, days_to_deadline: 12, pending_request: false, trashed_at: null, exported_after_trash: false, ...over,
});

const mount = (rows: Array<Record<string, unknown>>) => {
  state.rows = rows;
  state.rpc.mockImplementation(async (fn: string) => (fn === 'admin_shops_due_deletion' ? { data: state.rows, error: null } : { data: null, error: null }));
  render(<ShopsDueDeletion />);
};

afterEach(() => {
  cleanup();
  state.rpc.mockReset();
  state.exportTenantData.mockClear();
});

describe('the order of a deletion', () => {
  it('nothing before the 90 days end; then the bin, then a copy, then the deletion', () => {
    expect(nextStep(shop({ is_due: false }) as never)).toBe('wait');
    expect(nextStep(shop() as never)).toBe('trash');
    expect(nextStep(shop({ trashed_at: '2026-11-01T00:00:00Z' }) as never)).toBe('export');
    expect(nextStep(shop({ trashed_at: '2026-11-01T00:00:00Z', exported_after_trash: true }) as never)).toBe('delete');
  });

  it('a payment proof waiting for review stops every step until it is reviewed', () => {
    expect(nextStep(shop({ pending_request: true }) as never)).toBe('review');
    expect(nextStep(shop({ pending_request: true, trashed_at: '2026-11-01T00:00:00Z', exported_after_trash: true }) as never)).toBe('review');
  });
});

describe('the list of shops due for deletion', () => {
  it('says that nothing is deleted by itself, and shows each shop with its dates and the days left', async () => {
    mount([shop()]);
    const row = await screen.findByTestId('due-shop-t1');
    expect(screen.getByRole('heading', { name: 'محلات مستحقة الحذف' })).toBeTruthy();
    expect(document.body.textContent).toContain('لا يُحذف أي محل تلقائياً');
    expect(row.textContent).toContain('Test Shop');
    expect(row.textContent).toContain('30 October 2026');
    expect(row.textContent).toContain('29 November 2026');
    expect(row.textContent).toContain('باقي 12 يوم');
  });

  it('an empty list says so', async () => {
    mount([]);
    expect(await screen.findByText('لا يوجد محل مستحق الحذف الآن.')).toBeTruthy();
  });

  it('a shop still inside its 90 days has no button at all', async () => {
    mount([shop({ is_due: false, days_to_deadline: 70 })]);
    const row = await screen.findByTestId('due-shop-t1');
    expect(within(row).queryByRole('button')).toBeNull();
    expect(row.textContent).toContain('لم يحن موعده');
  });

  it('a shop with a proof under review has no deletion button, and says why', async () => {
    mount([shop({ pending_request: true })]);
    const row = await screen.findByTestId('due-shop-t1');
    expect(within(row).queryByRole('button')).toBeNull();
    expect(row.textContent).toContain('إثبات دفع ينتظر المراجعة');
  });

  it('the final deletion asks for the shop\'s name, and does nothing until it is typed exactly', async () => {
    mount([shop({ trashed_at: '2026-11-01T00:00:00Z', exported_after_trash: true })]);
    fireEvent.click(await screen.findByRole('button', { name: 'حذف نهائي' }));
    const dialog = screen.getByRole('dialog');
    const confirm = within(dialog).getByRole('button', { name: 'تأكيد الحذف النهائي' }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'Test Sho' } });
    expect(confirm.disabled).toBe(true);
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'Test Shop' } });
    expect(confirm.disabled).toBe(false);
    expect(state.rpc).not.toHaveBeenCalledWith('permanently_delete_tenant', expect.anything());
    fireEvent.click(confirm);
    await waitFor(() => expect(state.rpc).toHaveBeenCalledWith('permanently_delete_tenant', { p_tenant_id: 't1', p_confirm_name: 'Test Shop' }));
  });

  it('the first step moves the shop to the bin, by its typed name', async () => {
    mount([shop()]);
    fireEvent.click(await screen.findByRole('button', { name: 'نقل إلى السلة' }));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'Test Shop' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'تأكيد النقل إلى السلة' }));
    await waitFor(() => expect(state.rpc).toHaveBeenCalledWith('trash_tenant', { p_tenant_id: 't1', p_confirm_name: 'Test Shop' }));
    expect(state.rpc).not.toHaveBeenCalledWith('permanently_delete_tenant', expect.anything());
  });

  it('the second step takes a copy of the shop\'s data', async () => {
    mount([shop({ trashed_at: '2026-11-01T00:00:00Z' })]);
    fireEvent.click(await screen.findByRole('button', { name: 'تصدير نسخة' }));
    await waitFor(() => expect(state.exportTenantData).toHaveBeenCalledWith('t1', 'Test Shop'));
  });

  it('a refused step says so and deletes nothing', async () => {
    mount([shop({ trashed_at: '2026-11-01T00:00:00Z', exported_after_trash: true })]);
    fireEvent.click(await screen.findByRole('button', { name: 'حذف نهائي' }));
    state.rpc.mockImplementation(async (fn: string) => (fn === 'admin_shops_due_deletion' ? { data: state.rows, error: null } : { data: null, error: { message: 'x' } }));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'Test Shop' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'تأكيد الحذف النهائي' }));
    expect((await screen.findByRole('alert')).textContent).toContain('تعذّر التنفيذ');
  });

  it('someone who is not the super admin sees no list', async () => {
    state.rpc.mockImplementation(async () => ({ data: null, error: { code: '42501' } }));
    render(<ShopsDueDeletion />);
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByRole('heading', { name: 'محلات مستحقة الحذف' })).toBeNull();
  });
});
