// @vitest-environment jsdom
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

// seen-reports-by-role-study.md, phase 5d: the reports' headline numbers are the
// database's (report_money_readings), for the period and the branch.
let reading: any;
let failing = false;
const asked: Array<[string, string]> = [];
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${Object.values(o).join(',')}` : k), i18n: { language: 'ar' } }),
}));
vi.mock('../PriceDisplay', () => ({ PriceDisplay: ({ amount }: { amount: number }) => <span>{`SAR ${amount}`}</span> }));
vi.mock('./usePeriodReadings', () => ({
  usePeriodReadings: (from: string, to: string) => {
    asked.push([from, to]);
    return failing ? { isError: true, data: undefined } : { isError: false, data: reading };
  },
  periodOf: (start: string, end: string, today: string) => ({ from: start ? start.slice(0, 10) : '2000-01-01', to: end ? end.slice(0, 10) : today }),
}));

import { PeriodReadings } from './PeriodReadings';
afterEach(() => { cleanup(); asked.length = 0; failing = false; });

const full = {
  sales: { orders: 3, gross: 402.5, tax: 52.5, returns: 23, returns_tax: 3, net: 379.5, net_ex_tax: 330, avg_order: 126.5 },
  discounts: { manual: 10, offers: 5 },
  collected: { total: 265, by_method: { cash: 100 } },
  receivables: { as_of: '2026-12-06', total: 337.5, d0_30: 187.5, d31_60: 0, d61_plus: 150 },
  on_time: { delivered: 2, on_time: 1 },
  turnaround_days: 2.7,
  customers: { total: 3, returning: 1 },
};

describe('the period\'s readings on the reports page', () => {
  it('shows each reading as the database counted it', () => {
    reading = full;
    render(<PeriodReadings dateRange={{ start: '2026-12-01', end: '2026-12-06' }} filtered={false} />);
    const get = (id: string) => document.getElementById(id)!.textContent;
    expect(get('period-net-sales')).toContain('SAR 379.5');
    expect(get('period-net-sales')).toContain('SAR 330');
    expect(get('period-collected')).toContain('SAR 265');
    expect(get('period-orders')).toContain('3');
    expect(get('period-orders')).toContain('SAR 126.5');
    expect(get('period-receivables')).toContain('SAR 337.5');
    expect(get('period-receivables')).toContain('SAR 150');
    expect(get('period-on-time')).toContain('50%');
    expect(get('period-turnaround')).toContain('2.7');
    expect(get('period-discounts')).toContain('SAR 10');
    expect(get('period-discounts')).toContain('SAR 5');
    expect(get('period-returning')).toContain('1');
    expect(asked[0]).toEqual(['2026-12-01', '2026-12-06']);
    expect(screen.queryByText('reports.period.filters_note')).toBeNull();
  });

  it('without the money (no permission): the counts only', () => {
    reading = { ...full, sales: { ...full.sales, gross: null, net: null, net_ex_tax: null, avg_order: null }, collected: null, receivables: null, discounts: null };
    render(<PeriodReadings dateRange={{ start: '', end: '' }} filtered={false} />);
    expect(document.getElementById('period-net-sales')).toBeNull();
    expect(document.getElementById('period-collected')).toBeNull();
    expect(document.getElementById('period-receivables')).toBeNull();
    expect(document.getElementById('period-orders')!.textContent).toContain('3');
    expect(document.getElementById('period-on-time')).toBeTruthy();
  });

  it('with a filter on the lists, it says the numbers are the whole period\'s', () => {
    reading = full;
    render(<PeriodReadings dateRange={{ start: '', end: '' }} filtered />);
    expect(screen.getByText('reports.period.filters_note')).toBeTruthy();
  });

  it('when they cannot load it says so', () => {
    failing = true;
    render(<PeriodReadings dateRange={{ start: '', end: '' }} filtered={false} />);
    expect(screen.getByText('reports.period.load_failed')).toBeTruthy();
  });
});
