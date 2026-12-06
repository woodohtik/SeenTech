// @vitest-environment jsdom
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${JSON.stringify(o)}` : k), i18n: { language: 'ar' } }),
}));
vi.mock('../../PriceDisplay', () => ({ PriceDisplay: ({ amount }: { amount: number }) => <span>{`SAR ${amount}`}</span> }));
import { AttentionCard } from './AttentionCard';

afterEach(cleanup);

// seen-reports-by-role-study.md, phase 6a/6c: the owner's «يحتاج انتباهك».
describe('«يحتاج انتباهك»', () => {
  it('names who and how much for each item', () => {
    render(<AttentionCard items={[
      { kind: 'vat', key: 'vat', due: { year: 2026, quarter: 4, deadline: '2027-01-31', daysLeft: 6 } },
      { kind: 'cash', key: 'c', staffName: 'Cashier A', day: '2026-12-06', difference: -15 },
      { kind: 'discount', key: 'd', orderNumber: 7, staffName: 'Cashier B', discount: 30, pct: 23.1 },
      { kind: 'returns', key: 'r', count: 2, total: 46 },
      { kind: 'alteration', key: 'a', orderNumber: 4, tailorName: 'Tailor B', reason: 'الكم طويل' },
    ]} />);
    const rows = screen.getAllByRole('listitem');
    expect(rows.map((r) => r.getAttribute('data-kind'))).toEqual(['vat', 'cash', 'discount', 'returns', 'alteration']);
    expect(rows[0].textContent).toContain('"count":6');
    expect(rows[1].textContent).toContain('Cashier A');
    expect(rows[1].textContent).toContain('SAR -15');
    expect(rows[2].textContent).toContain('"pct":23.1');
    expect(rows[2].textContent).toContain('Cashier B');
    expect(rows[3].textContent).toContain('SAR 46');
    expect(rows[4].textContent).toContain('الكم طويل');
  });

  it('a quiet day says so', () => {
    render(<AttentionCard items={[]} />);
    expect(screen.getByText('home.attention.none')).toBeTruthy();
  });
});
