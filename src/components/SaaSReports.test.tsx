// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import type { RevenueReport } from '../lib/saasRevenue';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }),
}));
vi.mock('./PriceDisplay', () => ({ PriceDisplay: ({ amount }: { amount: number }) => <span data-amount={amount}>{amount}</span> }));

let report: RevenueReport | undefined;
vi.mock('./superadmin/adminData', () => ({
  useRevenueReport: () => ({ data: report, isLoading: false, isFetching: false, isError: false, refetch: vi.fn() }),
}));

import SaaSReports from './SaaSReports';

const base: RevenueReport = { totalRevenue: 0, mrr: 0, mrrPrev: 0, arr: 0, arpu: 0, payingShops: 0, monthly: [], unpaidPaidPlan: [] };
afterEach(cleanup);

describe('«التقارير المالية»: the dashboard report, a sentence when nothing is paid', () => {
  it('no payment: the empty sentence, not a chart, and zeros', () => {
    report = base;
    const { container } = render(<SaaSReports />);
    expect(screen.getByText('saas.console.no_payments')).toBeTruthy();
    expect(container.querySelector('[data-reports-empty]')).not.toBeNull();
    expect([...container.querySelectorAll('[data-amount]')].map((e) => e.getAttribute('data-amount'))).toEqual(['0', '0', '0', '0']);
  });

  it("the report's own MRR, ARR and average, as the dashboard shows them", () => {
    report = { ...base, totalRevenue: 999, mrr: 83.25, arr: 999, arpu: 83.25, payingShops: 1, monthly: [{ monthStart: new Date().toISOString().slice(0, 8) + '01', revenue: 999 }] };
    const { container } = render(<SaaSReports />);
    expect(container.querySelector('[data-reports-empty]')).toBeNull();
    expect([...container.querySelectorAll('[data-amount]')].map((e) => e.getAttribute('data-amount'))).toEqual(['999', '83.25', '999', '83.25']);
  });
});
