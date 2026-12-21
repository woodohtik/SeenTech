// @vitest-environment jsdom
import React from 'react';
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';

// seen-mobile-first-task.md, phase 1, rule 1: the phone's bottom bar -- the role's sections, «+» in the
// middle, «المزيد» at the end; hidden on the task pages (rule 5) and while the keyboard is up.
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));

import { MobileTabBar } from './MobileTabBar';
import type { MobileNavItem } from '../../config/navigation';

const TABS: MobileNavItem[] = [
  { id: 'dashboard', to: '/dashboard', labelKey: 'common.dashboard', icon: 'home' },
  { id: 'orders', to: '/orders', labelKey: 'common.orders', icon: 'shopping-bag' },
  { id: 'customers', to: '/customers', labelKey: 'common.customers', icon: 'user-circle' },
];

function Where() { return <p data-testid="where">{useLocation().pathname}</p>; }
const show = (at: string, more: Partial<React.ComponentProps<typeof MobileTabBar>> = {}) => {
  const onMore = vi.fn();
  const onCreate = vi.fn();
  render(
    <MemoryRouter initialEntries={[at]}>
      <MobileTabBar tabs={TABS} onMore={onMore} onCreate={onCreate} {...more} />
      <Routes><Route path="*" element={<Where />} /></Routes>
    </MemoryRouter>,
  );
  return { onMore, onCreate };
};

/** jsdom has no visualViewport: one whose height can be set, as the keyboard sets it. */
function fakeViewport(height: number) {
  const listeners: Array<() => void> = [];
  const vv = { height, addEventListener: (_: string, f: () => void) => listeners.push(f), removeEventListener: () => {} };
  Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true });
  Object.defineProperty(window, 'innerHeight', { value: 844, configurable: true });
  return (h: number) => { vv.height = h; act(() => listeners.forEach((f) => f())); };
}

afterEach(() => { cleanup(); Reflect.deleteProperty(window, 'visualViewport'); });

describe('MobileTabBar', () => {
  it('two sections, «+», the third, «المزيد»: five places in that order', () => {
    show('/orders');
    const nav = screen.getByRole('navigation');
    const names = Array.from(nav.querySelectorAll('a,button')).map((el) => el.getAttribute('aria-label') || el.textContent);
    expect(names).toEqual(['common.dashboard', 'common.orders', 'mobile.create', 'common.customers', 'mobile.more']);
  });

  it('the page open is the current one, its children too', () => {
    show('/orders');
    expect(screen.getByRole('link', { name: 'common.orders' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('link', { name: 'common.dashboard' }).getAttribute('aria-current')).toBeNull();
    cleanup();
    show('/customers/abc');
    expect(screen.getByRole('link', { name: 'common.customers' }).getAttribute('aria-current')).toBe('page');
  });

  it('a section opens with one press; «+» and «المزيد» open their sheets', () => {
    const { onMore, onCreate } = show('/dashboard');
    fireEvent.click(screen.getByRole('link', { name: 'common.customers' }));
    expect(screen.getByTestId('where').textContent).toBe('/customers');
    fireEvent.click(screen.getByRole('button', { name: 'mobile.create' }));
    expect(onCreate).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'mobile.more' }));
    expect(onMore).toHaveBeenCalledOnce();
  });

  it('no «+» for whoever has nothing to create (the tailor)', () => {
    show('/my-work', { tabs: TABS.slice(1, 2), onCreate: undefined });
    expect(screen.queryByRole('button', { name: 'mobile.create' })).toBeNull();
    expect(screen.getByRole('button', { name: 'mobile.more' })).toBeTruthy();
  });

  it('hidden on the task pages: the new order, the new customer, the customer\'s page', () => {
    for (const at of ['/orders/new', '/customers/new', '/customers/abc/edit']) {
      show(at);
      expect(screen.queryByRole('navigation')).toBeNull();
      cleanup();
    }
  });

  it('hidden while the keyboard is up, back when it goes down', () => {
    const setHeight = fakeViewport(844);
    show('/orders');
    expect(screen.getByRole('navigation')).toBeTruthy();
    setHeight(500);
    expect(screen.queryByRole('navigation')).toBeNull();
    setHeight(844);
    expect(screen.getByRole('navigation')).toBeTruthy();
  });

  it('64px and the safe area under it; every place 44px at least', () => {
    show('/orders');
    const nav = screen.getByRole('navigation');
    expect(nav.className).toContain('pb-[env(safe-area-inset-bottom)]');
    expect(nav.querySelector('[data-tabbar-row]')?.className).toContain('h-16');
    for (const el of Array.from(nav.querySelectorAll('a,button'))) expect(el.className).toMatch(/min-h-11|h-14/);
  });
});
