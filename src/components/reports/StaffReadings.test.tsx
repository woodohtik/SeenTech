// @vitest-environment jsdom
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

// seen-reports-by-role-study.md, phase 6a (ف8): the cash differences by
// cashier and the discounts by employee, for the reports' period.
let state: { data?: unknown; error?: { code?: string } | null } = {};
const asked: Array<[string, string]> = [];
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${JSON.stringify(o)}` : k), i18n: { language: 'ar' } }),
}));
vi.mock('../PriceDisplay', () => ({ PriceDisplay: ({ amount }: { amount: number }) => <span>{`SAR ${amount}`}</span> }));
vi.mock('../home/attentionReadings', () => ({
  usePeriodAttention: (from: string, to: string) => { asked.push([from, to]); return { data: state.data, error: state.error ?? null, isError: !!state.error }; },
}));
vi.mock('./usePeriodReadings', () => ({ periodOf: (s: string, e: string) => ({ from: s, to: e }) }));
import { StaffReadings } from './StaffReadings';

afterEach(() => { cleanup(); asked.length = 0; state = {}; });

const raw = {
  cash: { limit: 10, flagged: [], by_cashier: [
    { staff_id: 'k1', staff_name: 'Cashier A', shifts: 2, total: -10, short: -15, over: 5, flagged: 1 },
    { staff_id: 'k2', staff_name: 'Cashier B', shifts: 1, total: 10, short: 0, over: 10, flagged: 0 },
  ] },
  discounts: { limit_pct: 20, big: [], by_staff: [
    { staff_id: 'k1', staff_name: 'Cashier A', orders: 2, manual: 30, offers: 10, pct: 13 },
    { staff_id: null, staff_name: null, orders: 1, manual: 5, offers: 0, pct: null },
  ] },
  returns: { count: 0, total: 0 }, alterations: [], tailors_ready: [],
};

describe('«حسب الموظف» on the reports page', () => {
  it("shows each cashier's closings and each employee's discounts for the period", () => {
    state = { data: raw };
    render(<StaffReadings dateRange={{ start: '2026-12-01', end: '2026-12-06' }} />);
    expect(asked[0]).toEqual(['2026-12-01', '2026-12-06']);
    const cash = screen.getByTestId('by-cashier').querySelectorAll('li');
    expect(cash).toHaveLength(2);
    expect(cash[0].textContent).toContain('Cashier A');
    // seen-readings-design-task.md, Q1: the shortage and the overage apart, no sum that cancels them.
    expect(cash[0].textContent).toContain('SAR 15');
    expect(cash[0].textContent).toContain('SAR 5');
    expect(cash[0].textContent).not.toContain('SAR -10');
    expect(cash[1].textContent).toContain('readings.sound');
    expect(cash[0].getAttribute('data-flagged')).toBe('true');
    expect(cash[1].getAttribute('data-flagged')).toBeNull();
    const disc = screen.getByTestId('discounts-by-staff').querySelectorAll('tbody tr');
    expect(disc[0].textContent).toContain('SAR 30');
    expect(disc[0].textContent).toContain('13%');
    expect(disc[1].textContent).toContain('reports.by_staff.unknown');
  });

  it('says «من البداية» when no start date is chosen, not a date ten years back', () => {
    state = { data: raw };
    const { container } = render(<StaffReadings dateRange={{ start: '', end: '2026-12-13' }} />);
    expect(container.textContent).toContain('reports.by_staff.from_start');
    expect(container.textContent).toContain('13/12/2026');
    expect(container.textContent).not.toContain(' – ');
  });

  it('says so when there is nothing in the period', () => {
    state = { data: { ...raw, cash: { ...raw.cash, by_cashier: [] }, discounts: { ...raw.discounts, by_staff: [] } } };
    render(<StaffReadings dateRange={{ start: '2026-12-01', end: '2026-12-06' }} />);
    expect(screen.getByText('reports.by_staff.no_closings')).toBeTruthy();
    expect(screen.getByText('reports.by_staff.no_discounts')).toBeTruthy();
  });

  it('is not there for whoever may not see the money', () => {
    state = { error: { code: '42501' } };
    const { container } = render(<StaffReadings dateRange={{ start: '', end: '' }} />);
    expect(container.textContent).toBe('');
  });
});
