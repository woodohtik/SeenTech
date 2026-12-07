// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { readFileSync } from 'node:fs';

// seen-quick-start-and-no-scroll-order-task.md, phase 2: «شغلي» is a tab inside «الطلبات», for whoever has work.
let perms: string[] = [];
let loading = false;
let staff: any = { id: 'S1', role: 'owner' };
let answers: Record<string, any> = {};
const asked = vi.fn();
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('../../contexts/StaffContext', () => ({ useStaff: () => ({ currentStaff: staff }) }));
vi.mock('../../hooks/usePermissions', () => ({ usePermissions: () => ({ hasPermission: (p: string) => perms.includes(p), loading }) }));
vi.mock('../../lib/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      asked(table);
      const c: any = { select: () => c, eq: () => c, not: () => c, is: () => c, maybeSingle: async () => answers[table], then: (ok: any, no: any) => Promise.resolve(answers[table]).then(ok, no) };
      return c;
    },
  },
}));

import { OrdersTabs, ordersTabPath } from './OrdersTabs';
import { useHasMyWork } from '../myWork/useHasMyWork';
import { DueTodayChip, isDueByToday, readOrdersLink, useOpenOrderByNumber } from './ordersLink';

const NONE = { staff: { data: { can_cut: false }, error: null }, orders: { count: 0, error: null }, order_alterations: { count: 0, error: null } };
const wrapper = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter>{children}</MemoryRouter></QueryClientProvider>
);
afterEach(() => { cleanup(); perms = []; loading = false; staff = { id: 'S1', role: 'owner' }; answers = {}; asked.mockClear(); window.history.replaceState(null, '', '/'); });
const has = () => renderHook(() => useHasMyWork(staff?.id), { wrapper }).result;

describe('who has «شغلي»', () => {
  it('nobody without its permission, and nothing is read for them', async () => {
    perms = ['orders.view']; answers = { ...NONE, orders: { count: 4, error: null } };
    const r = has();
    expect(r.current).toEqual({ has: false, settled: true });
    expect(asked).not.toHaveBeenCalled();
  });

  it('the tailor, with nothing read', () => {
    perms = ['orders.my_work']; staff = { id: 'T1', role: 'tailor' };
    expect(has().current).toEqual({ has: true, settled: true });
    expect(asked).not.toHaveBeenCalled();
  });

  it('an owner who does not sew: the permission is not enough', async () => {
    perms = ['orders.my_work', 'orders.view']; answers = NONE;
    const r = has();
    expect(r.current).toEqual({ has: false, settled: false });
    await waitFor(() => expect(r.current).toEqual({ has: false, settled: true }));
  });

  it('an owner with an open order given to them', async () => {
    perms = ['orders.my_work']; answers = { ...NONE, orders: { count: 1, error: null } };
    const r = has();
    await waitFor(() => expect(r.current).toEqual({ has: true, settled: true }));
  });

  it('a cashier with «يقص»', async () => {
    perms = ['orders.my_work']; staff = { id: 'C1', role: 'cashier' }; answers = { ...NONE, staff: { data: { can_cut: true }, error: null } };
    const r = has();
    await waitFor(() => expect(r.current).toEqual({ has: true, settled: true }));
  });

  it('someone with an alteration that came back and is not finished', async () => {
    perms = ['orders.my_work']; answers = { ...NONE, order_alterations: { count: 2, error: null } };
    const r = has();
    await waitFor(() => expect(r.current).toEqual({ has: true, settled: true }));
  });

  it('a reading that failed hides the tab and sends nobody away', async () => {
    perms = ['orders.my_work']; answers = { ...NONE, orders: { count: null, error: new Error('down') } };
    const r = has();
    await waitFor(() => expect(asked).toHaveBeenCalledTimes(3));
    await act(async () => { await Promise.resolve(); });
    expect(r.current).toEqual({ has: false, settled: false });
  });

  it('while the permissions load: not yet', () => {
    loading = true; perms = ['orders.my_work'];
    expect(has().current).toEqual({ has: false, settled: false });
  });

  it('counts only: no order is fetched', () => {
    const src = readFileSync('src/components/myWork/useHasMyWork.ts', 'utf8');
    expect(src.match(/head: true/g)).toHaveLength(2);
    expect(src).toContain("staleTime: 60_000");
  });
});

describe('the tabs of «الطلبات»', () => {
  const tabs = () => [...screen.getByRole('group', { name: 'common.orders' }).children] as HTMLElement[];

  it('on the orders page: the two lists switch in place', () => {
    perms = ['orders.view'];
    const onSelect = vi.fn();
    render(<OrdersTabs active="active" onSelect={onSelect} />, { wrapper });
    expect(tabs().map((e) => [e.tagName, e.textContent, e.getAttribute('aria-pressed')])).toEqual([['BUTTON', 'orders.active_orders', 'true'], ['BUTTON', 'orders.completed_orders', 'false']]);
    fireEvent.click(screen.getByRole('button', { name: 'orders.completed_orders' }));
    expect(onSelect).toHaveBeenCalledWith('completed');
  });

  it('an owner without work sees no «شغلي» tab', async () => {
    perms = ['orders.view', 'orders.my_work']; answers = NONE;
    render(<OrdersTabs active="active" onSelect={() => undefined} />, { wrapper });
    await waitFor(() => expect(asked).toHaveBeenCalledTimes(3));
    await act(async () => { await Promise.resolve(); });
    expect(tabs()).toHaveLength(2);
  });

  it('with work: the third tab opens /my-work', async () => {
    perms = ['orders.view', 'orders.my_work']; answers = { ...NONE, orders: { count: 1, error: null } };
    render(<OrdersTabs active="active" onSelect={() => undefined} />, { wrapper });
    const mine = await screen.findByRole('link', { name: 'my_work.title' });
    expect(mine.getAttribute('href')).toBe('/my-work');
    expect(tabs()).toHaveLength(3);
  });

  it('on /my-work: the same bar, «شغلي» lit, the first two back to the orders on their tab', () => {
    perms = ['orders.view', 'orders.my_work']; staff = { id: 'T1', role: 'tailor' };
    render(<OrdersTabs active="my_work" />, { wrapper });
    expect(tabs().map((e) => [e.textContent, e.getAttribute('href'), e.getAttribute('aria-current')])).toEqual([
      ['orders.active_orders', '/orders', null], ['orders.completed_orders', '/orders?tab=completed', null], ['my_work.title', '/my-work', 'page'],
    ]);
    expect(ordersTabPath('active')).toBe('/orders');
  });

  it('three tabs in one line, each 44px high; the tour still finds the bar', () => {
    perms = ['orders.view', 'orders.my_work']; staff = { id: 'T1', role: 'tailor' };
    render(<OrdersTabs active="my_work" />, { wrapper });
    const bar = document.getElementById('tour-orders-tabs')!;
    expect(bar.getAttribute('data-tour')).toBe('orders-tabs');
    expect(bar.className).toContain('flex');
    expect(bar.className).not.toContain('flex-wrap');
    for (const tab of tabs()) { expect(tab.className).toContain('min-h-11'); expect(tab.className).toContain('flex-1'); expect(tab.className).toContain('whitespace-nowrap'); }
  });

  it('whoever may not see the orders has «شغلي» alone', () => {
    perms = ['orders.my_work']; staff = { id: 'T1', role: 'tailor' };
    render(<OrdersTabs active="my_work" />, { wrapper });
    expect(tabs().map((e) => e.textContent)).toEqual(['my_work.title']);
  });

  it('one bar for the two pages; «شغلي»\'s content stays its own page', () => {
    const orders = readFileSync('src/components/Orders.tsx', 'utf8');
    expect(orders).toContain('<OrdersTabs active={activeTab}');
    expect(orders).not.toContain('MyWork');
    expect(orders).not.toContain('id="tour-orders-tabs"');
    expect(readFileSync('src/components/myWork/MyWork.tsx', 'utf8')).toContain('<OrdersTabs active="my_work" />');
    // On /my-work the menu lights «الطلبات».
    expect(readFileSync('src/components/Layout.tsx', 'utf8')).toContain("(item.to === '/orders' && location.pathname === '/my-work')");
  });
});

describe('what a link to «الطلبات» carries', () => {
  it('the tab, the search and «طلبات اليوم»', () => {
    expect(readOrdersLink('')).toEqual({ q: '', tab: 'active', dueToday: false });
    expect(readOrdersLink('?tab=completed')).toMatchObject({ tab: 'completed' });
    expect(readOrdersLink('?tab=else&q=%201042%20&due=today')).toEqual({ q: '1042', tab: 'active', dueToday: true });
  });

  it('due today or before it; an order without a date is not', () => {
    const now = new Date(2026, 11, 7, 15);
    expect(isDueByToday('2026-12-07T00:00:00+00:00', now)).toBe(true);
    expect(isDueByToday('2026-12-01', now)).toBe(true);
    expect(isDueByToday('2026-12-08', now)).toBe(false);
    expect(isDueByToday(null, now)).toBe(false);
    expect(isDueByToday('', now)).toBe(false);
  });

  it('the filter is seen and can be removed', () => {
    const clear = vi.fn();
    render(<DueTodayChip onClear={clear} />);
    expect(screen.getByTestId('orders-due-today').textContent).toContain('orders.due_today_filter');
    const off = screen.getByRole('button', { name: 'orders.clear_filter' });
    expect(off.className).toContain('min-h-11');
    fireEvent.click(off);
    expect(clear).toHaveBeenCalledOnce();
  });

  it('a search that names one order by its number opens it, once the list has loaded, once', () => {
    window.history.replaceState(null, '', '/orders?q=1042');
    const open = vi.fn();
    const list = [{ orderNumber: 1042, id: 'a' }, { orderNumber: 10420, id: 'b' }];
    const { rerender } = renderHook(({ loading: l }) => useOpenOrderByNumber(list, l, open), { initialProps: { loading: true } });
    expect(open).not.toHaveBeenCalled();
    rerender({ loading: false });
    expect(open).toHaveBeenCalledExactlyOnceWith(list[0]);
    rerender({ loading: true });
    rerender({ loading: false });
    expect(open).toHaveBeenCalledOnce();
  });

  it('a name, or a number two orders share, opens nothing: the list is filtered', () => {
    window.history.replaceState(null, '', '/orders?q=77');
    const open = vi.fn();
    renderHook(() => useOpenOrderByNumber([{ orderNumber: 77 }, { orderNumber: '77' }], false, open));
    expect(open).not.toHaveBeenCalled();
  });
});
