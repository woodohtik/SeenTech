// @vitest-environment jsdom
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

// seen-reports-by-role-study.md, section 3.3: the accountant's «الرئيسية», money only.
let perms: string[] = [];
let failing = false;
vi.mock('../../contexts/StaffContext', () => ({ useStaff: () => ({ currentStaff: { id: 's', role: 'accountant' } }) }));
vi.mock('../../hooks/usePermissions', () => ({ usePermissions: () => ({ hasPermission: (p: string) => perms.includes(p) }) }));
vi.mock('../../lib/direction', () => ({ useDirection: () => ({ t: (k: string) => k, dir: 'rtl' }) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: any) => (typeof o === 'string' ? k : k), i18n: { language: 'ar' } }) }));
vi.mock('../Header', () => ({ default: ({ title }: { title: string }) => <h1>{title}</h1> }));
vi.mock('../PriceDisplay', () => ({ PriceDisplay: ({ amount }: { amount: number }) => <span>{amount}</span> }));
vi.mock('./useAccountantData', () => ({
  useAccountantData: (tenant: string) => (failing ? { isError: true, data: undefined } : {
    data: tenant ? {
      today: { netSales: 100, collected: { cash: 60, network: 40 } },
      month: { netSales: 900, collected: { cash: 500, network: 400 } },
      shifts: [{ id: 'a', staffName: 'الكاشير', endTime: null, difference: -15, flagged: true }, { id: 'b', staffName: 'ثاني', endTime: null, difference: 5, flagged: false }],
      vat: { due: { year: 2026, quarter: 4, deadline: '2027-01-31', daysLeft: 56 }, netVatDue: 120, enabled: true },
      aging: { upTo30: 100, upTo60: 0, over60: 30, total: 130 },
      supplierDues: 700,
      commissions: { total: 50, byTailor: [{ name: 'سالم', amount: 50 }] },
      returns: { count: 2, amount: 80 },
    } : undefined,
  }),
}));

import { AccountantHome } from './AccountantHome';
afterEach(() => cleanup());

test('the money, the shift differences (red past 10 riyals), the tax, the debts, commissions, suppliers, returns', () => {
  perms = ['dashboard.revenue', 'reports.tax', 'reports.financial'];
  render(<AccountantHome tenantId="T" />);
  expect(screen.getByTestId('home-network-total').textContent).toContain('40');
  expect(screen.getByTestId('home-network-total').textContent).toContain('400');
  const flagged = screen.getByTestId('home-shift-differences').querySelectorAll('[data-flagged]');
  expect(flagged).toHaveLength(1);
  expect(flagged[0].textContent).toContain('الكاشير');
  expect(screen.getByTestId('home-vat-due').textContent).toContain('120');
  expect(screen.getByTestId('home-debt-aging').textContent).toContain('130');
  expect(screen.getByTestId('home-commissions').textContent).toContain('سالم');
  expect(document.getElementById('home-supplier-dues')?.textContent).toContain('700');
});

test('each part by its permission: without reports.tax no tax, without reports.financial no shifts or commissions', () => {
  perms = ['dashboard.revenue'];
  render(<AccountantHome tenantId="T" />);
  expect(screen.getByTestId('home-money-by-method')).toBeTruthy();
  expect(screen.queryByTestId('home-vat-due')).toBeNull();
  expect(screen.queryByTestId('home-shift-differences')).toBeNull();
  expect(screen.queryByTestId('home-commissions')).toBeNull();
});

test('no measurements, no customers, no workshop on it', () => {
  perms = ['dashboard.revenue', 'reports.tax', 'reports.financial'];
  render(<AccountantHome tenantId="T" />);
  expect(screen.queryByTestId('home-workshop-load')).toBeNull();
  expect(screen.queryByText(/measurement|customers/i)).toBeNull();
});

test('when its figures cannot load it says so, not «loading» forever', () => {
  failing = true;
  perms = ['dashboard.inventory', 'dashboard.revenue', 'reports.tax', 'reports.financial', 'suppliers.manage', 'inventory.transfer'];
  try {
    render(<AccountantHome tenantId="T" />);
    expect(screen.getByText('home.load_failed')).toBeTruthy();
    expect(screen.queryByText('home.loading')).toBeNull();
  } finally { failing = false; }
});
