// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';

// seen-mobile-first-task.md, phase 1, rule 2: the phone's top bar -- 52px, the page's name (or a way back
// on a task page), the page's search, and the assistant. No shop name, no logo.
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('../help/helpClipContext', () => ({ useHelpClipHost: () => null }));

import { MobileTopBar } from './MobileTopBar';
import { useMobileSearch } from './useMobileSearch';

function Where() { return <p data-testid="where">{useLocation().pathname}</p>; }
function PageWithSearch() {
  const [q, setQ] = useState('');
  useMobileSearch({ value: q, onChange: setQ, placeholder: 'orders.search' });
  return <p data-testid="q">{q}</p>;
}
const show = (at: string, props: Partial<React.ComponentProps<typeof MobileTopBar>> = {}, page: React.ReactNode = null) => render(
  <MemoryRouter initialEntries={[at]}>
    <MobileTopBar title="الطلبات" {...props} />
    {page}
    <Routes><Route path="*" element={<Where />} /></Routes>
  </MemoryRouter>,
);

afterEach(cleanup);

describe('MobileTopBar', () => {
  it('the page\'s name; 52px under the safe area; no shop name', () => {
    show('/orders');
    const bar = screen.getByRole('banner');
    expect(bar.textContent).toContain('الطلبات');
    expect(bar.className).toContain('pt-[env(safe-area-inset-top)]');
    expect(bar.querySelector('[data-topbar-row]')?.className).toContain('h-[3.25rem]');
    expect(bar.querySelector('[data-shop-name]')).toBeNull();
    expect(screen.queryByRole('button', { name: 'common.back' })).toBeNull();
  });

  it('a task page: a way back where the bar\'s section is', () => {
    show('/orders/new', { title: 'طلب جديد' });
    fireEvent.click(screen.getByRole('button', { name: 'common.back' }));
    expect(screen.getByTestId('where').textContent).toBe('/orders');
    cleanup();
    show('/customers/abc/edit', { title: 'تعديل بيانات العميل' });
    fireEvent.click(screen.getByRole('button', { name: 'common.back' }));
    expect(screen.getByTestId('where').textContent).toBe('/customers');
  });

  it('no search button on a page without one', () => {
    show('/dashboard');
    expect(screen.queryByRole('button', { name: 'mobile.search' })).toBeNull();
  });

  it('the page\'s search: the box takes the title\'s place, typing filters the page, closing clears it', () => {
    show('/orders', {}, <PageWithSearch />);
    fireEvent.click(screen.getByRole('button', { name: 'mobile.search' }));
    const box = screen.getByRole('searchbox');
    expect(box.getAttribute('placeholder')).toBe('orders.search');
    expect(box.getAttribute('enterkeyhint')).toBe('search');
    expect(box.className).toContain('text-base');
    expect(screen.getByRole('banner').textContent).not.toContain('الطلبات');
    fireEvent.change(box, { target: { value: 'سعد' } });
    expect(screen.getByTestId('q').textContent).toBe('سعد');
    fireEvent.click(screen.getByRole('button', { name: 'mobile.search_close' }));
    expect(screen.getByTestId('q').textContent).toBe('');
    expect(screen.queryByRole('searchbox')).toBeNull();
  });

  it('✦ opens the assistant, when it is on for this shop', () => {
    const onAssistant = vi.fn();
    show('/orders', { onAssistant });
    fireEvent.click(screen.getByRole('button', { name: 'ai.launcher' }));
    expect(onAssistant).toHaveBeenCalledOnce();
    cleanup();
    show('/orders');
    expect(screen.queryByRole('button', { name: 'ai.launcher' })).toBeNull();
  });

  it('every button 44px', () => {
    show('/orders/new', { title: 'طلب جديد', onAssistant: () => {} }, <PageWithSearch />);
    for (const b of screen.getAllByRole('button')) expect(b.className).toContain('h-11 w-11');
  });
});
