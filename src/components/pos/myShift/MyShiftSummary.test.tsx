// @vitest-environment jsdom
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, expect, test, vi } from 'vitest';

// seen-reports-by-role-study.md, section 3.4: «ورديتي» reads only this shift's rows.
const asked: Array<[string, string, string]> = [];
const data: Record<string, unknown[]> = {
  orders: [{ status: 'completed', discount_amount: 10 }, { status: 'completed', discount_amount: 0 }],
  payments: [{ method: 'cash', amount: 70 }, { method: 'network', amount: 30 }],
  sales_returns: [],
};
vi.mock('../../../lib/supabase/client', () => ({
  supabase: { from: (table: string) => ({ select: () => ({ eq: (col: string, val: string) => { asked.push([table, col, val]); return Promise.resolve({ data: data[table], error: null }); } }) }) },
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('../../PriceDisplay', () => ({ PriceDisplay: ({ amount }: { amount: number }) => <span>{amount}</span> }));

import { MyShiftSummary } from './MyShiftSummary';
afterEach(() => cleanup());

test('my invoices, discounts and sales by method, from this shift only', async () => {
  render(<QueryClientProvider client={new QueryClient()}><MyShiftSummary shiftId="S1" /></QueryClientProvider>);
  expect((await screen.findByTestId('my-shift-invoices')).textContent).toBe('2');
  const box = screen.getByTestId('my-shift');
  expect(box.textContent).toContain('common.payment_methods.cash');
  expect(box.textContent).toContain('70');
  expect(box.textContent).toContain('10');
  expect(asked.every(([, col, val]) => col === 'shift_id' && val === 'S1')).toBe(true);
  expect(asked.map(([t]) => t).sort()).toEqual(['orders', 'payments', 'sales_returns']);
});
