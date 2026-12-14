// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));
vi.mock('../../hooks/useVerticalConfig', () => ({ useVerticalConfig: () => ({ modules: ['pos', 'orders'] }) }));
vi.mock('./HelpClipPopover', () => ({ default: () => null }));
vi.mock('./HelpClipModal', () => ({ default: () => null }));

import { HelpClipHost, useHelpClipHost } from './HelpClipHost';
import { MobileTopBar } from '../mobile/MobileTopBar';
import { HelpClipsPrefsItem } from './HelpClipsPrefsItem';
import { readPrefs, writePrefs } from './helpClipPrefs';

// seen-help-clips-task.md, phase 1: «▶ شاهد الشرح» on the phone and the tablet -- since seen-mobile-first-task.md the ▶ of the
// phone's top bar (MobileTopBar) -- and the switch in «تفضيلاتي».
beforeEach(() => localStorage.clear());
afterEach(cleanup);

function Open() {
  const host = useHelpClipHost();
  return <output data-testid="open">{host?.open ? `${host.open.id}:${host.open.mode}` : ''}</output>;
}
const at = (path: string, ui: React.ReactNode, can: (k: string) => boolean = () => true) => render(
  <MemoryRouter initialEntries={[path]}><HelpClipHost userId="u1" can={can}>{ui}<Open /></HelpClipHost></MemoryRouter>,
);

describe('«▶ شاهد الشرح» in the head of the page', () => {
  it('on a page with a clip: under 1024px only, and it opens the page\'s clip from below', () => {
    at('/orders', <MobileTopBar title="x" />);
    const button = screen.getByRole('button', { name: /help\.clips\.watch/ });
    expect(button.closest('header')?.className).toMatch(/\blg:hidden\b/);
    expect(button.className).toMatch(/\bh-11\b/);
    fireEvent.click(button);
    expect(screen.getByTestId('open').textContent).toBe('orders:sheet');
  });

  it('on «طلب جديد»: the new order\'s clip', () => {
    at('/orders/new', <MobileTopBar title="x" />);
    fireEvent.click(screen.getByRole('button', { name: /help\.clips\.watch/ }));
    expect(screen.getByTestId('open').textContent).toBe('new_order:sheet');
  });

  it('a page without a clip, or a person without its permission: no button', () => {
    at('/settings', <MobileTopBar title="x" />);
    expect(screen.queryByRole('button', { name: /help\.clips\.watch/ })).toBeNull();
    cleanup();
    at('/customers', <MobileTopBar title="x" />, (k) => k !== 'customers.view');
    expect(screen.queryByRole('button', { name: /help\.clips\.watch/ })).toBeNull();
  });

  it('outside the app\'s frame (no host): nothing, and no error', () => {
    render(<MemoryRouter><MobileTopBar title="x" /></MemoryRouter>);
    expect(screen.queryByRole('button', { name: /help\.clips\.watch/ })).toBeNull();
  });

  // seen-mobile-first-task.md, rule 2: under 1024px the page's name is in the phone's top bar, and the clip's ▶ with it --
  // once, not again in the page's head (the button is for the phone and the tablet only).
  it('the phone\'s top bar carries it, not the page heads', () => {
    expect(readFileSync('src/components/mobile/MobileTopBar.tsx', 'utf8')).toContain("help.openNow(clip, e.currentTarget, 'sheet')");
    expect(readFileSync('src/components/ui/PageHeader.tsx', 'utf8')).not.toContain('<MobileTopBar title="x" />');
    expect(readFileSync('src/components/Sales.tsx', 'utf8')).not.toContain('<MobileTopBar title="x" />');
  });
});

describe('«فيديوهات الشرح عند التمرير» in «تفضيلاتي»', () => {
  it('a switch: off and on, kept for the person', () => {
    at('/orders', <HelpClipsPrefsItem />);
    const toggle = screen.getByRole('switch', { name: /help\.clips\.pref_title/ });
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    expect(readPrefs('u1').enabled).toBe(false);
    fireEvent.click(toggle);
    expect(readPrefs('u1').enabled).toBe(true);
  });

  it('«إعادة إظهار الكل»: the watched and the turned-off clips come back', () => {
    writePrefs('u1', { enabled: true, plays: { orders: 2 }, off: { cash: true } });
    at('/orders', <HelpClipsPrefsItem />);
    fireEvent.click(screen.getByRole('button', { name: 'help.clips.reset_all' }));
    expect(readPrefs('u1')).toEqual({ enabled: true, plays: {}, off: {} });
  });

  it('beside «إعادة الجولة» in the menu', () => {
    const menu = readFileSync('src/components/UserPreferencesMenu.tsx', 'utf8');
    expect(menu.indexOf('<HelpClipsPrefsItem')).toBeGreaterThan(menu.indexOf("t('settings_page.appearance.restart_tour')"));
  });
});
