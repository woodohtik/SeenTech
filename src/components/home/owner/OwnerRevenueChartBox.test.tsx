// @vitest-environment jsdom
import React from 'react';
import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';

// seen-full-live-test-2026-12-13-task.md, ت17: «تحليل الإيرادات» showed the four figures with no chart. The chart's box
// was `h-72 ... flex-1` in a column with no spare height: flex-1 made its basis 0, so it measured 0px tall
// (1312×0 on staging) and the chart drew nothing. The box keeps its own height now, and the chart draws in it.
vi.mock('recharts', async () => {
  const actual = await vi.importActual<typeof import('recharts')>('recharts');
  // jsdom has no layout: the box's size, as the browser gives it.
  return { ...actual, ResponsiveContainer: ({ children }: { children: React.ReactElement }) => <div style={{ width: 600, height: 288 }}>{React.cloneElement(children, { width: 600, height: 288 } as never)}</div> };
});
import RevenueChart from '../../dashboard/RevenueChart';
import { REVENUE_CHART_BOX } from './OwnerRevenueSection';

afterEach(cleanup);

it('the chart box keeps its height: no flex-1, which squeezed it to nothing', () => {
  expect(REVENUE_CHART_BOX).toMatch(/\bh-72\b/);
  expect(REVENUE_CHART_BOX).not.toMatch(/\bflex-1\b/);
  expect(REVENUE_CHART_BOX).toMatch(/\bshrink-0\b/);
  expect(readFileSync('src/components/home/owner/OwnerRevenueSection.tsx', 'utf8')).toContain('className={REVENUE_CHART_BOX}');
});

it('RevenueChart draws in a box with a size', () => {
  const t = ((k: string, d?: string) => d ?? k) as never;
  const data = [{ date: '1', revenue: 100, ordersCount: 1 }, { date: '2', revenue: 250, ordersCount: 2 }];
  const { container } = render(<RevenueChart chartData={data} chartViewMode={'daily' as never} isRtl maxRevenueDay={data[1] as never} totalPeriodRevenue={350} avgDailyRevenue={175} t={t} />);
  expect(container.querySelector('svg.recharts-surface')).toBeTruthy();
});
