// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${JSON.stringify(o)}` : k), i18n: { language: 'ar', dir: () => 'rtl' } }),
}));
vi.mock('../PriceDisplay', () => ({ PriceDisplay: ({ amount }: { amount: number }) => <span>{`SAR ${amount}`}</span> }));
// recharts measures the page; the bars are not what is checked here.
vi.mock('recharts', () => {
  const Box = ({ children }: { children?: React.ReactNode }) => <div>{children}</div>;
  return { ResponsiveContainer: Box, BarChart: Box, Bar: Box, XAxis: Box, YAxis: Box, CartesianGrid: Box, Tooltip: Box };
});

import DashboardOverview from './DashboardOverview';
import type { RevenueReport } from '../../lib/saasRevenue';

const report: RevenueReport = {
  totalRevenue: 999, mrr: 83.25, mrrPrev: 0, arr: 999, arpu: 83.25, payingShops: 1,
  monthly: [{ monthStart: '2026-12-01T00:00:00', revenue: 999 }], unpaidPaidPlan: ['a', 'b', 'c', 'd'],
};

afterEach(cleanup);

// seen-superadmin-audit-2026-12-10-task.md, phase 1: every figure is the report's.
describe('DashboardOverview', () => {
  it('shows the report\'s MRR, ARR and paying shops -- no figure of its own', () => {
    render(<DashboardOverview report={report} counts={{ shops: 13, paid: 5, trial: 4 }} planCounts={[]} />);
    expect(screen.getByText('SAR 83.25')).toBeTruthy();
    expect(screen.getByText('SAR 999')).toBeTruthy();
    expect(screen.getByTestId('kpi-paying').textContent).toContain('1');
  });

  it('no last month: growth is «—», never a made-up percentage or «مستقر»', () => {
    render(<DashboardOverview report={report} counts={{ shops: 13, paid: 5, trial: 4 }} planCounts={[]} />);
    expect(screen.getByTestId('kpi-mrr').textContent).toContain('—');
    expect(document.body.textContent).not.toMatch(/12\.4|مستقر|stable/i);
  });

  it('a real growth figure when there was a last month', () => {
    render(<DashboardOverview report={{ ...report, mrr: 110, mrrPrev: 100 }} counts={{ shops: 1, paid: 1, trial: 0 }} planCounts={[]} />);
    expect(screen.getByTestId('kpi-mrr').textContent).toContain('+10%');
  });

  it('the shops on a paid plan with no payment are pointed out', () => {
    render(<DashboardOverview report={report} counts={{ shops: 13, paid: 5, trial: 4 }} planCounts={[]} />);
    expect(screen.getByTestId('kpi-paying').textContent).toContain('saas.console.kpi.unpaid_note:{"count":4}');
  });

  it('no payment at all: a sentence, not an empty chart', () => {
    render(<DashboardOverview report={{ ...report, monthly: [] }} counts={{ shops: 0, paid: 0, trial: 0 }} planCounts={[]} />);
    expect(screen.getByText('saas.console.no_payments')).toBeTruthy();
  });
});
