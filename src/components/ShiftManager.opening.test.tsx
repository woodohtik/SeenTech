// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

// seen-live-audit-round4-2026-12-03-task.md, M7 (founder question 3, default):
// the last shift of this branch closed with 290 counted in the drawer; the new
// shift suggested 0. It now suggests 290, and the employee can change it.
let lastClosed: { actual_cash: number | null } | null = { actual_cash: 290 };
const calls: string[][] = [];
const chain: Record<string, unknown> = {};
for (const k of ['select', 'eq', 'order', 'limit']) chain[k] = (...a: unknown[]) => { calls.push([k, ...a.map(String)]); return chain; };
chain.maybeSingle = async () => {
  const closedQuery = calls.some(([k, a, b]) => k === 'eq' && a === 'status' && b === 'closed');
  calls.length = 0;
  return { data: closedQuery ? lastClosed : null, error: null };
};
vi.mock('../lib/supabase/client', () => ({ supabase: { from: () => chain, rpc: vi.fn() } }));
vi.mock('../contexts/StaffContext', () => ({ useStaff: () => ({ currentStaff: { id: 's1', name: 'سالم', branchId: 'b1' } }) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));
vi.mock('motion/react', () => ({ motion: { div: (p: React.HTMLAttributes<HTMLDivElement>) => { const { initial: _i, animate: _a, transition: _t, ...rest } = p as Record<string, unknown>; return <div {...(rest as React.HTMLAttributes<HTMLDivElement>)} />; } } }));

import ShiftManager from './ShiftManager';

afterEach(() => cleanup());

const box = () => screen.getByLabelText('shift_manager.opening_balance_label') as HTMLInputElement;

describe('the opening balance of a new shift', () => {
  it('suggests what the last closed shift counted in the drawer', async () => {
    lastClosed = { actual_cash: 290 };
    render(<ShiftManager tenantId="t1" onShiftOpen={() => {}} />);
    await screen.findByRole('dialog');
    await waitFor(() => expect(box().value).toBe('290'));
  });

  // seen-order-speed-number-fields-task.md, phase 3 (batch 2): a NumberField -- 0 is the grey placeholder, not a 0 to delete.
  it('empty when there is no closed shift yet (0 is the placeholder)', async () => {
    lastClosed = null;
    render(<ShiftManager tenantId="t1" onShiftOpen={() => {}} />);
    await screen.findByRole('dialog');
    await new Promise((r) => setTimeout(r, 20));
    expect(box().type).toBe('text');
    expect(box().value).toBe('');
  });

  it('٥٠٠ typed is 500', async () => {
    lastClosed = null;
    render(<ShiftManager tenantId="t1" onShiftOpen={() => {}} />);
    await screen.findByRole('dialog');
    fireEvent.focus(box());
    fireEvent.change(box(), { target: { value: '٥٠٠' } });
    expect(box().value).toBe('500');
  });
});
