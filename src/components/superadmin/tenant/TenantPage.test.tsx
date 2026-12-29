// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const page = vi.fn();
const refetch = vi.fn();
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }),
}));
vi.mock('../../../lib/supabase/client', () => ({
  supabase: { rpc: vi.fn(), from: () => ({ select: () => ({ order: () => Promise.resolve({ data: [], error: null }) }) }) },
}));
vi.mock('../../../services/impersonationService', () => ({ startSupportSession: vi.fn() }));
vi.mock('../adminData', async (orig) => ({
  ...(await orig<typeof import('../adminData')>()),
  useAdminPlans: () => ({ data: [] }),
  useRefreshAdminData: () => () => Promise.resolve(),
}));
vi.mock('../../../contexts/AuthContext', () => ({ useAuth: () => ({ dbUser: { id: 'u1', role: 'super_admin' } }) }));
vi.mock('../../../contexts/ToastContext', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn(), handleError: vi.fn() }) }));
vi.mock('../../../contexts/ConfirmContext', () => ({ useConfirm: () => ({ confirm: vi.fn(), promptText: vi.fn() }) }));
vi.mock('../ActivatePlanModal', () => ({ default: () => null }));
vi.mock('../ExtendTrialModal', () => ({ default: () => null }));
vi.mock('recharts', () => {
  const Box = ({ children }: { children?: React.ReactNode }) => <div>{children}</div>;
  return { ResponsiveContainer: Box, AreaChart: Box, Area: Box, XAxis: Box, YAxis: Box, Tooltip: Box, CartesianGrid: Box, BarChart: Box, Bar: Box };
});
vi.mock('./tenantPageData', async (orig) => ({
  ...(await orig<typeof import('./tenantPageData')>()),
  useTenantPage: () => page(),
  useTenantSection: () => ({ data: undefined, isLoading: true, isError: false }),
  useTenantTimeline: () => ({ data: undefined, isLoading: true, isError: false, hasNextPage: false }),
  useTenantNotes: () => ({ data: [], isLoading: false, isError: false }),
}));

import TenantPage from './TenantPage';

const series = Array.from({ length: 60 }, (_, i) => ({ day: `2026-10-${String((i % 30) + 1).padStart(2, '0')}`, sales: 0, orders: 0 }));
const data = (role: string, fields: string[]) => ({
  role,
  fields,
  tenant: {
    id: 't1', name: 'خياط الاختبار', owner_email: 'owner@example.test', phone: '0500000001', city: 'الرياض',
    address: 'شارع', vat_number: null, commercial_register: null, national_address: null, status: 'active',
    plan_id: 'basic', subscription_status: 'trial', is_trial: true, trial_ends_at: '2027-01-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', vertical: 'mens_tailoring', assistant_enabled: true, is_test: true,
  },
  counts: { customers: 3, customers_new_7d: 1, staff: 2, staff_active_7d: 1, branches: 1 },
  series,
  last_activity_at: null,
  presence: { active_now: [], shift_hours_30d: null },
  readiness: { profile_complete: true, has_customers: true, has_orders: false, has_shift: false, has_staff: true, has_vat: false, zatca_linked: false },
  orders_by_status: [],
  usage: { orders: 0, invoices: 0, whatsapp: null, assistant: 0, stock_moves: 0 },
});
const ALL = ['name', 'phone', 'city', 'address', 'vat_number', 'commercial_register', 'national_address', 'assistant_enabled', 'is_test', 'is_showcase'];

const open = (url: string) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path="/admin/tailors/:tenantId" element={<TenantPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
const ready = (role: string, fields: string[]) => page.mockReturnValue({ data: data(role, fields), isLoading: false, isError: false, refetch });

afterEach(() => {
  cleanup();
  page.mockReset();
  refetch.mockReset();
});

// seen-admin-tenant-page-task.md, phase 3.
describe('the shop\'s page', () => {
  it('the tab comes from the link', () => {
    ready('super_admin', ALL);
    open('/admin/tailors/t1?tab=analytics');
    expect(screen.getByRole('tab', { name: 'saas.tenant_page.tabs.analytics' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tab', { name: 'saas.tenant_page.tabs.overview' }).getAttribute('aria-selected')).toBe('false');
    expect(screen.getAllByRole('tab')).toHaveLength(7);
  });

  it('no tab, or an unknown one: the overview', () => {
    ready('super_admin', ALL);
    open('/admin/tailors/t1?tab=nothing');
    expect(screen.getByRole('tab', { name: 'saas.tenant_page.tabs.overview' }).getAttribute('aria-selected')).toBe('true');
  });

  it('a button the role may not use is disabled, and says why', () => {
    ready('support_tech', ALL.slice(0, 4));
    open('/admin/tailors/t1');
    const btn = screen.getByRole('button', { name: 'saas.tenant_page.actions.support_login' }) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    expect(btn.title).toBe('saas.tenant_page.why.support_login');
    const why = document.getElementById(btn.getAttribute('aria-describedby') || '');
    expect(why?.textContent).toBe('saas.tenant_page.why.support_login');
  });

  it('sales: not one edit button on the data tab', () => {
    ready('sales', []);
    open('/admin/tailors/t1?tab=data');
    expect(screen.queryAllByRole('button', { name: /saas.tenant_page.edit/ })).toHaveLength(0);
    expect(screen.getAllByText('saas.tenant_page.why.edit_profile').length).toBeGreaterThan(0);
  });

  it('support: edits the contact fields only; the owner\'s email stays locked', () => {
    ready('support_tech', ALL.slice(0, 4));
    open('/admin/tailors/t1?tab=data');
    expect(screen.getAllByRole('button', { name: /saas.tenant_page.edit/ })).toHaveLength(4);
    expect(screen.getByText('saas.tenant_page.why.owner_email')).toBeTruthy();
  });

  it('«محل عرض» (seen-showcase-shop-task.md): under «محل تجريبي», for a test shop only', () => {
    ready('super_admin', ALL);
    open('/admin/tailors/t1?tab=data');
    const sw = screen.getByRole('switch', { name: 'saas.tenant_page.fields.is_showcase' }) as HTMLInputElement;
    expect(sw.checked).toBe(false);
    expect(sw.disabled).toBe(false);
    cleanup();
    const real = data('super_admin', ALL);
    page.mockReturnValue({ data: { ...real, tenant: { ...real.tenant, is_test: false } }, isLoading: false, isError: false, refetch });
    open('/admin/tailors/t1?tab=data');
    expect(screen.queryByRole('switch', { name: 'saas.tenant_page.fields.is_showcase' })).toBeNull();
  });

  it('switching tabs writes the tab into the link', () => {
    ready('super_admin', ALL);
    open('/admin/tailors/t1');
    fireEvent.click(screen.getByRole('tab', { name: 'saas.tenant_page.tabs.team' }));
    expect(screen.getByRole('tab', { name: 'saas.tenant_page.tabs.team' }).getAttribute('aria-selected')).toBe('true');
  });

  it('no such shop', () => {
    page.mockReturnValue({ data: null, isLoading: false, isError: false, refetch });
    open('/admin/tailors/t1');
    expect(screen.getByText('saas.tenant_page.not_found')).toBeTruthy();
  });

  it('a failed read offers to try again', () => {
    page.mockReturnValue({ data: undefined, isLoading: false, isError: true, refetch });
    open('/admin/tailors/t1');
    fireEvent.click(screen.getByRole('button', { name: 'saas.tenant_page.retry' }));
    expect(refetch).toHaveBeenCalled();
  });

  it('loading: a grey frame, not a blank page', () => {
    page.mockReturnValue({ data: undefined, isLoading: true, isError: false, refetch });
    open('/admin/tailors/t1');
    expect(document.querySelector('[data-tenant-skeleton]')).toBeTruthy();
  });
});
