// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';

vi.mock('recharts', () => { const Pass = ({ children }: { children?: any }) => <>{children}</>; return { BarChart: Pass, Bar: Pass, XAxis: Pass, YAxis: Pass, CartesianGrid: Pass, Tooltip: Pass, ResponsiveContainer: Pass, Cell: Pass }; });
vi.mock('../../PriceDisplay', () => ({ PriceDisplay: ({ amount }: { amount: number }) => <span>{amount}</span> }));

import ReportsProfitLossTab from './ReportsProfitLossTab';

afterEach(cleanup);
const t = ((k: string, o?: Record<string, unknown>) => (o && 'n' in o ? `${k}:${o.n}` : k)) as any;
const stats = (o: Record<string, unknown>) => ({ netSalesExclVat: 1246.09, cogs: 0, grossProfit: 1246.09, grossMargin: 100, operatingExpenses: 0, netProfit: 1246.09, netMargin: 100, chartData: [], ...o });

// seen-full-live-test-2026-12-13-task.md, م2: «الأرباح والخسائر» says the same as the home card.
describe('«الأرباح والخسائر» margins', () => {
  it('no cost recorded: no «هامش 100%», «ما ينحسب» in its place', () => {
    const { container } = render(<ReportsProfitLossTab t={t} profitLossStats={stats({ costCoverage: 0 })} />);
    expect(container.textContent).not.toContain('reports.pl_margin:100');
    expect(container.textContent).toContain('home.owner.profit_no_cost');
  });
  it('cost for part of the sales: the margins, and how much has a cost', () => {
    const { container } = render(<ReportsProfitLossTab t={t} profitLossStats={stats({ cogs: 300, grossMargin: 75.9, netMargin: 75.9, costCoverage: 40 })} />);
    expect(container.textContent).toContain('reports.pl_margin:75.9');
    expect(container.textContent).toContain('home.owner.profit_partial_cost:40');
  });
});
