// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

// No open shift for this employee.
const noShift = { maybeSingle: async () => ({ data: null, error: null }) };
const chain: Record<string, unknown> = {};
for (const k of ['select', 'eq', 'order', 'limit']) chain[k] = () => chain;
Object.assign(chain, noShift);
vi.mock('../lib/supabase/client', () => ({ supabase: { from: () => chain, rpc: vi.fn() } }));
vi.mock('../contexts/StaffContext', () => ({ useStaff: () => ({ currentStaff: { id: 's1', name: 'سالم', branchId: 'b1' } }) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));
vi.mock('motion/react', () => ({ motion: { div: (p: React.HTMLAttributes<HTMLDivElement>) => { const { initial: _i, animate: _a, transition: _t, ...rest } = p as Record<string, unknown>; return <div {...(rest as React.HTMLAttributes<HTMLDivElement>)} />; } } }));

import ShiftManager from './ShiftManager';

afterEach(() => cleanup());

// seen-full-live-audit-2026-12-02-task.md, M8: «فتح وردية جديدة» could not be
// closed -- no button, Esc did nothing. Whoever pressed «بيع جديد» by mistake
// had to open a shift or reload the page.
describe('the open-shift window can be left', () => {
  it('has «إلغاء», and it leaves without opening a shift', async () => {
    const onCancel = vi.fn(); const onShiftOpen = vi.fn();
    render(<ShiftManager tenantId="t1" onShiftOpen={onShiftOpen} onCancel={onCancel} />);
    fireEvent.click(await screen.findByRole('button', { name: 'common.cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onShiftOpen).not.toHaveBeenCalled();
  });

  it('Esc leaves it too', async () => {
    const onCancel = vi.fn();
    render(<ShiftManager tenantId="t1" onShiftOpen={() => {}} onCancel={onCancel} />);
    await screen.findByRole('dialog');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('where there is nowhere to go back to, there is no «إلغاء»', async () => {
    render(<ShiftManager tenantId="t1" onShiftOpen={() => {}} />);
    await screen.findByRole('dialog');
    expect(screen.queryByRole('button', { name: 'common.cancel' })).toBeNull();
  });

  it('M5 (accessibility): the opening balance has a name', async () => {
    render(<ShiftManager tenantId="t1" onShiftOpen={() => {}} />);
    await screen.findByRole('dialog');
    expect(screen.getByRole('spinbutton', { name: 'shift_manager.opening_balance_label' })).toBeTruthy();
  });
});
