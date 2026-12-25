// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));
const rpc = vi.fn();
vi.mock('../../lib/supabase/client', () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...a) } }));
let hasOrders = false;
vi.mock('../../hooks/useShopHasOrders', () => ({ useShopHasOrders: () => hasOrders }));

import CelebrationProvider from './CelebrationProvider';
import { celebrate, resetCelebrations } from './celebrate';

function Where() { return <span data-testid="where">{useLocation().pathname + useLocation().search}</span>; }

function tree(path: string, hasPermission: (p: string) => boolean, held?: boolean) {
  return (
    <MemoryRouter initialEntries={[path]}>
      <CelebrationProvider tenantId="t-1" hasPermission={hasPermission} held={held} />
      <Routes><Route path="*" element={<Where />} /></Routes>
    </MemoryRouter>
  );
}

function show(path: string, hasPermission: (p: string) => boolean = () => true, held?: boolean) {
  return render(tree(path, hasPermission, held));
}

describe('CelebrationProvider (seen-first-time-celebrations-task.md, phase 2)', () => {
  beforeEach(() => {
    rpc.mockReset(); resetCelebrations(); hasOrders = false;
    window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }) as never;
  });
  afterEach(() => { cleanup(); resetCelebrations(); });

  it('claimed for the first time: the card, and its button takes the next step', async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    show('/customers');
    await act(async () => { await celebrate('first_customer'); });
    expect(screen.getByRole('status').getAttribute('data-celebration')).toBe('first_customer');
    fireEvent.click(screen.getByRole('button', { name: 'celebrate.act.new_order' }));
    expect(screen.getByTestId('where').textContent).toBe('/orders/new');
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('claimed before (false): no card', async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    show('/customers');
    await act(async () => { await celebrate('first_customer'); });
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('several at once: only the most important shows', async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    show('/orders/new');
    await act(async () => { await celebrate(['first_payment', 'first_order'], { orderId: 'o-9' }); });
    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(screen.getByRole('status').getAttribute('data-celebration')).toBe('first_order');
  });

  it('a lesser one right after, while the card shows: kept quiet (question 5)', async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    show('/orders/new');
    await act(async () => { await celebrate('first_order', { orderId: 'o-9' }); });
    await act(async () => { await celebrate('first_payment'); });
    expect(screen.getByRole('status').getAttribute('data-celebration')).toBe('first_order');
  });

  it('no button without the permission of the page it opens', async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    show('/customers', () => false);
    await act(async () => { await celebrate('first_customer'); });
    expect(screen.queryByRole('button', { name: 'celebrate.act.new_order' })).toBeNull();
  });

  it('first customer added from the order page: no «طلب جديد»', async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    show('/orders/new');
    await act(async () => { await celebrate('first_customer'); });
    expect(screen.getByRole('status')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'celebrate.act.new_order' })).toBeNull();
  });

  it("Salem's panel open: the card waits, and shows once the panel closes", async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    const always = () => true;
    const view = show('/inventory', always, true);
    await act(async () => { await celebrate('first_fabric'); });
    expect(screen.queryByRole('status')).toBeNull();
    view.rerender(tree('/inventory', always, false));
    expect(screen.getByRole('status').getAttribute('data-celebration')).toBe('first_fabric');
  });
});
