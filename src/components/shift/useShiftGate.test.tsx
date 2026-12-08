// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

// seen-remove-pos-mens-tailoring-task.md, phase 2: the shift is opened where the money is taken.
const state = vi.hoisted(() => ({
  shift: null as { id: string } | null,
  fails: false,
  cached: null as { id: string } | null,
}));
vi.mock('../../lib/supabase/client', () => ({
  supabase: {
    from: () => {
      const q: any = {};
      for (const m of ['select', 'eq']) q[m] = () => q;
      q.maybeSingle = async () => (state.fails ? { data: null, error: { message: 'Failed to fetch' } } : { data: state.shift, error: null });
      return q;
    },
  },
}));
vi.mock('../../contexts/StaffContext', () => ({ useStaff: () => ({ currentStaff: { id: 's1', name: 'موظف' } }) }));
vi.mock('../../lib/offline/posOfflineState', () => ({ cachedOpenShift: () => state.cached }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));
vi.mock('../ShiftManager', () => ({
  default: (p: { onShiftOpen: (s: unknown) => void; onCancel?: () => void; alternative?: { label: string; onClick: () => void } }) => (
    <div role="dialog" aria-label="shift_manager.title">
      <button onClick={() => { state.shift = { id: 'new' }; p.onShiftOpen({ id: 'new' }); }}>confirm-open</button>
      {p.alternative && <button onClick={p.alternative.onClick}>{p.alternative.label}</button>}
      {p.onCancel && <button onClick={p.onCancel}>cancel</button>}
    </div>
  ),
}));

import { depositAfterGate, useShiftGate, type ShiftGate } from './useShiftGate';

let gate!: ShiftGate;
function Host({ amount = 100 }: { amount?: number }) {
  gate = useShiftGate('t1');
  return <div>{gate.notice(amount)}{gate.window}</div>;
}
const settled = () => waitFor(() => expect(gate.open).not.toBe(undefined));

afterEach(() => { cleanup(); state.shift = null; state.fails = false; state.cached = null; });

describe('the notice under the paid amount', () => {
  it('no open shift and money to take: «ما فيه وردية مفتوحة» with «افتح الوردية»', async () => {
    render(<Host />);
    expect(await screen.findByText('shift_gate.no_open_shift')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'shift_gate.open_shift' })).toBeTruthy();
  });

  it('nothing when no money is taken, or when the shift is open', async () => {
    render(<Host amount={0} />);
    await waitFor(() => expect(gate.open).toBe(false));
    expect(screen.queryByText('shift_gate.no_open_shift')).toBeNull();
    cleanup();
    state.shift = { id: 'sh1' };
    render(<Host />);
    await waitFor(() => expect(gate.open).toBe(true));
    expect(screen.queryByText('shift_gate.no_open_shift')).toBeNull();
  });

  it('the button opens the same shift window; after it the notice is gone', async () => {
    render(<Host />);
    fireEvent.click(await screen.findByRole('button', { name: 'shift_gate.open_shift' }));
    fireEvent.click(screen.getByRole('button', { name: 'confirm-open' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByText('shift_gate.no_open_shift')).toBeNull();
    expect(gate.open).toBe(true);
  });
});

describe('before taking money', () => {
  it('an open shift: goes on at once, no window', async () => {
    state.shift = { id: 'sh1' };
    render(<Host />);
    await settled();
    let answer = '';
    await act(async () => { answer = await gate.ensure(); });
    expect(answer).toBe('open');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('no shift: the window opens first, and opening the shift lets the save go on', async () => {
    render(<Host />);
    await settled();
    let answer = '';
    let pending!: Promise<string>;
    act(() => { pending = gate.ensure({ skipLabel: 'shift_gate.save_without_deposit' }); });
    fireEvent.click(await screen.findByRole('button', { name: 'confirm-open' }));
    await act(async () => { answer = await pending; });
    expect(answer).toBe('open');
  });

  it('«احفظ بدون العربون» is an explicit choice in the window, and «إلغاء» stops the save', async () => {
    render(<Host />);
    await settled();
    let pending!: Promise<string>;
    act(() => { pending = gate.ensure({ skipLabel: 'shift_gate.save_without_deposit' }); });
    fireEvent.click(await screen.findByRole('button', { name: 'shift_gate.save_without_deposit' }));
    expect(await pending).toBe('skip');
    act(() => { pending = gate.ensure({ skipLabel: 'shift_gate.save_without_deposit' }); });
    fireEvent.click(await screen.findByRole('button', { name: 'cancel' }));
    expect(await pending).toBe('cancel');
  });

  it('without a skip label the window has no way round the shift', async () => {
    render(<Host />);
    await settled();
    act(() => { void gate.ensure(); });
    await screen.findByRole('dialog');
    expect(screen.queryByRole('button', { name: 'shift_gate.save_without_deposit' })).toBeNull();
  });

  it('a shift opened elsewhere since the page loaded is seen: no window', async () => {
    render(<Host />);
    await waitFor(() => expect(gate.open).toBe(false));
    state.shift = { id: 'sh2' };
    let answer = '';
    await act(async () => { answer = await gate.ensure(); });
    expect(answer).toBe('open');
  });

  it('no network: the save is not held (the server decides when it syncs), and no false «no shift»', async () => {
    state.fails = true;
    render(<Host />);
    await waitFor(() => expect(gate.open).toBe(null));
    expect(screen.queryByText('shift_gate.no_open_shift')).toBeNull();
    let answer = '';
    await act(async () => { answer = await gate.ensure({ skipLabel: 'x' }); });
    expect(answer).toBe('open');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

// Phase 2 item 2: «تأكيد وإنشاء الطلب» with money and no shift opens the window first,
// instead of saving the order and dropping the deposit.
describe('a new order\'s deposit', () => {
  const gateSaying = (a: 'open' | 'skip' | 'cancel') => ({ ensure: vi.fn(async () => a) });

  it('no money taken: the shift is not asked about', async () => {
    const g = gateSaying('cancel');
    expect(await depositAfterGate(g, 0, 'skip')).toBe(0);
    expect(g.ensure).not.toHaveBeenCalled();
  });

  it('the shift is open (or just opened): the deposit is saved as entered', async () => {
    const g = gateSaying('open');
    expect(await depositAfterGate(g, 150, 'احفظ بدون العربون')).toBe(150);
    expect(g.ensure).toHaveBeenCalledWith({ skipLabel: 'احفظ بدون العربون' });
  });

  it('«احفظ بدون العربون»: the order is saved with no deposit, by the person\'s own choice', async () => {
    expect(await depositAfterGate(gateSaying('skip'), 150, 'x')).toBe(0);
  });

  it('«إلغاء»: nothing is saved', async () => {
    expect(await depositAfterGate(gateSaying('cancel'), 150, 'x')).toBeNull();
  });
});
