// @vitest-environment jsdom
import React from 'react';
import { readFileSync } from 'node:fs';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

// seen-ready-made-vertical-task.md, phase 2 item 6: a ready-made shop makes nothing to order -- no
// «مدة الإنجاز», no «الالتزام بالموعد», no late orders, no tailors.
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));
vi.mock('../PriceDisplay', () => ({ PriceDisplay: ({ amount }: { amount: number }) => <span>{`SAR ${amount}`}</span> }));
vi.mock('./usePeriodReadings', () => ({
  usePeriodReadings: () => ({ isError: false, data: {
    sales: { orders: 3, gross: 100, tax: 13, returns: 0, returns_tax: 0, net: 100, net_ex_tax: 87, avg_order: 33 },
    on_time: { delivered: 0, on_time: 0 }, turnaround_days: null, customers: { total: 1, returning: 0 },
  } }),
  periodOf: (start: string, end: string) => ({ from: start, to: end }),
}));
import { PeriodReadings } from './PeriodReadings';
afterEach(cleanup);

describe('a ready-made shop\'s reports', () => {
  it('no on-time or turnaround reading', () => {
    render(<PeriodReadings dateRange={{ start: '', end: '' }} filtered={false} orderWork={false} />);
    expect(document.getElementById('period-orders')).not.toBeNull();
    expect(document.getElementById('period-on-time')).toBeNull();
    expect(document.getElementById('period-turnaround')).toBeNull();
  });

  it('any other shop: as before', () => {
    render(<PeriodReadings dateRange={{ start: '', end: '' }} filtered={false} />);
    expect(document.getElementById('period-on-time')).not.toBeNull();
    expect(document.getElementById('period-turnaround')).not.toBeNull();
  });

  it('the general tab drops the late orders for a ready-made shop', () => {
    const tab = readFileSync('src/components/reports/tabs/ReportsGeneralTab.tsx', 'utf8');
    expect(tab).toContain('orderWork={!readyMade}');
    expect(tab).toMatch(/!readyMade && \(\s*<ReadingGrid/);
  });
});
