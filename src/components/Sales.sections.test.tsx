// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

// seen-remove-pos-mens-tailoring-task.md, phase 1: the section with and without the selling screen.
const state = vi.hoisted(() => ({
  modules: ['pos', 'orders', 'inventory', 'invoicing', 'customers'] as string[],
  permissions: ['sales.view', 'invoices.view', 'shifts.manage'] as string[],
  openShift: null as Record<string, unknown> | null,
}));

vi.mock('../lib/supabase/client', () => {
  const query = () => {
    const q: any = {};
    for (const m of ['select', 'eq', 'order', 'limit']) q[m] = () => q;
    q.maybeSingle = async () => ({ data: state.openShift, error: null });
    q.single = async () => ({ data: state.openShift, error: null });
    q.then = (resolve: (v: unknown) => unknown) => resolve({ data: [], error: null });
    return q;
  };
  const channel = () => { const c: any = {}; c.on = () => c; c.subscribe = () => c; c.unsubscribe = () => {}; return c; };
  return { supabase: { from: query, rpc: async () => ({ data: 0, error: null }), channel, removeChannel: () => {} } };
});
vi.mock('../contexts/StaffContext', () => ({ useStaff: () => ({ currentStaff: { id: 's1', name: 'موظف', role: 'cashier' } }) }));
vi.mock('../contexts/ToastContext', () => ({ useToast: () => ({ handleError: vi.fn(), showToast: vi.fn() }) }));
vi.mock('../hooks/usePermissions', () => ({ usePermissions: () => ({ hasPermission: (p: string) => state.permissions.includes(p), loading: false }) }));
vi.mock('../hooks/useVerticalConfig', () => ({ useVerticalConfig: () => ({ modules: state.modules, loading: false }) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));
vi.mock('../lib/offline/posOfflineState', () => ({ cachedOpenShift: () => null, rememberOpenShift: () => {} }));
vi.mock('./POS', () => ({ default: () => <div data-testid="pos-screen" /> }));
vi.mock('./SalesRecord', () => ({ default: (p: { filterStatus?: string }) => <div data-testid={p.filterStatus ? 'returns-record' : 'invoices-record'} /> }));
vi.mock('./SalesReturns', () => ({ default: () => <div data-testid="returns-screen" /> }));
vi.mock('./CreditNotes', () => ({ default: () => <div data-testid="credit-notes" /> }));
vi.mock('./ShiftManager', () => ({ default: () => <div data-testid="open-shift-form" /> }));
vi.mock('./ShiftHistory', () => ({ default: () => <div data-testid="shift-history" /> }));
vi.mock('./ShiftClosingModal', () => ({ default: () => <div data-testid="close-shift-window" /> }));
vi.mock('./CashOperationsModal', () => ({ default: () => <div data-testid="cash-operations-window" /> }));
vi.mock('./Branding', () => ({ default: () => null }));
vi.mock('./sales/StaleShiftBanner', () => ({ StaleShiftNotice: () => null })); // its own test: sales/StaleShiftBanner.test.tsx

import Sales from './Sales';

const ALL = ['pos', 'orders', 'inventory', 'invoicing', 'customers'];
const NO_POS = ['orders', 'inventory', 'invoicing', 'customers'];
const topTabs = () => Array.from(document.querySelectorAll('#tour-pos-tabs button')).map((b) => b.textContent?.trim());
const subTabs = () => Array.from(document.querySelectorAll('#tour-pos-subtabs button')).map((b) => b.textContent?.trim());
const ready = () => waitFor(() => expect(document.querySelector('#tour-pos-tabs')).not.toBeNull());

afterEach(() => {
  cleanup();
  state.modules = ALL;
  state.permissions = ['sales.view', 'invoices.view', 'shifts.manage'];
  state.openShift = null;
});

describe('a shop with the selling screen: as it is today', () => {
  it('three tabs, the selling one first, the invoices and credit notes under it', async () => {
    render(<Sales tenantId="t1" />);
    await ready();
    expect(screen.getAllByRole('heading', { level: 2 })[0].textContent).toBe('sales.title');
    expect(topTabs()).toEqual(['sales.pos', 'sales.returns', 'sales.shifts']);
    expect(subTabs()).toEqual(['sales.new_sale', 'sales.sales_record', 'sales.credit_notes']);
    // No open shift: it opens on the record, as before.
    expect(screen.getByTestId('invoices-record')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'sales.new_sale' }));
    expect(screen.getByTestId('open-shift-form')).toBeTruthy();
  });

  it('with an open shift it opens on the selling screen', async () => {
    state.openShift = { id: 'sh1', tenant_id: 't1', staff_id: 's1', staff_name: 'موظف', opening_balance: 0, start_time: '2026-12-08T08:00:00Z', status: 'open' };
    render(<Sales tenantId="t1" />);
    await ready();
    expect(screen.getByTestId('pos-screen')).toBeTruthy();
  });
});

describe('a shop without the selling screen: «الصندوق والفواتير»', () => {
  it('no selling tab and no selling screen; it opens on the shift', async () => {
    state.modules = NO_POS;
    render(<Sales tenantId="t1" />);
    await ready();
    expect(screen.getAllByRole('heading', { level: 2 })[0].textContent).toBe('sales.title_cash_invoices');
    expect(topTabs()).toEqual(['sales.shifts', 'sales.invoices', 'sales.returns']);
    expect(subTabs()).toEqual(['sales.current_shift', 'sales.shifts_record']);
    expect(screen.queryByTestId('pos-screen')).toBeNull();
    expect(screen.queryByRole('button', { name: 'sales.new_sale' })).toBeNull();
  });

  it('the shift is opened from the shift tab itself, with no trip to a selling screen', async () => {
    state.modules = NO_POS;
    render(<Sales tenantId="t1" />);
    await ready();
    fireEvent.click(screen.getByRole('button', { name: 'sales.open_shift_here' }));
    expect(screen.getByTestId('open-shift-form')).toBeTruthy();
    expect(screen.queryByTestId('pos-screen')).toBeNull();
  });

  it('with an open shift there is still no selling screen', async () => {
    state.modules = NO_POS;
    state.openShift = { id: 'sh1', tenant_id: 't1', staff_id: 's1', staff_name: 'موظف', opening_balance: 0, start_time: '2026-12-08T08:00:00Z', status: 'open' };
    render(<Sales tenantId="t1" />);
    await ready();
    expect(screen.queryByTestId('pos-screen')).toBeNull();
    expect(screen.getByRole('heading', { name: 'sales.current_shift' })).toBeTruthy();
  });

  it('the invoices tab holds the invoices and the credit notes', async () => {
    state.modules = NO_POS;
    render(<Sales tenantId="t1" />);
    await ready();
    fireEvent.click(screen.getByRole('button', { name: 'sales.invoices' }));
    expect(subTabs()).toEqual(['sales.invoices', 'sales.credit_notes']);
    expect(screen.getByTestId('invoices-record')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'sales.credit_notes' }));
    expect(screen.getByTestId('credit-notes')).toBeTruthy();
  });
});

// Phase 4 items 2 and 3: what the selling screen's head carried is in the shift tab.
describe('a shop without the selling screen: the work of the drawer is in the shift tab', () => {
  const OPEN = { id: 'sh1', tenant_id: 't1', staff_id: 's1', staff_name: 'موظف', opening_balance: 0, start_time: '2026-12-08T08:00:00Z', status: 'open' };
  it('putting money in and taking it out of the drawer', async () => {
    state.modules = NO_POS;
    state.openShift = OPEN;
    render(<Sales tenantId="t1" />);
    await ready();
    fireEvent.click(screen.getAllByRole('button', { name: /sales\.cash_operations/ })[0]);
    expect(screen.getByTestId('cash-operations-window')).toBeTruthy();
  });
  it('closing the shift, where its Z report is made', async () => {
    state.modules = NO_POS;
    state.openShift = OPEN;
    render(<Sales tenantId="t1" />);
    await ready();
    fireEvent.click(screen.getAllByRole('button', { name: /sales\.close_shift/ })[0]);
    expect(screen.getByTestId('close-shift-window')).toBeTruthy();
  });
  it('the log of the shifts', async () => {
    state.modules = NO_POS;
    render(<Sales tenantId="t1" />);
    await ready();
    expect(subTabs()).toEqual(['sales.current_shift', 'sales.shifts_record']);
    fireEvent.click(screen.getByRole('button', { name: 'sales.shifts_record' }));
    expect(screen.getByTestId('shift-history')).toBeTruthy();
  });
});

describe('each tab by its permission', () => {
  it('the accountant sees the invoices only, in both kinds of shop', async () => {
    state.permissions = ['invoices.view'];
    for (const modules of [NO_POS, ALL]) {
      state.modules = modules;
      render(<Sales tenantId="t1" />);
      await ready();
      expect(topTabs()).toEqual(['sales.invoices']);
      expect(screen.getByTestId('invoices-record')).toBeTruthy();
      expect(screen.queryByTestId('pos-screen')).toBeNull();
      expect(screen.queryByTestId('open-shift-form')).toBeNull();
      cleanup();
    }
  });
});
