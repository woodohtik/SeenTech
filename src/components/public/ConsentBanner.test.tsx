// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ i18n: { language: 'ar' } }) }));

import ConsentBanner from './ConsentBanner';

// seen-auth-page-polish-task.md: the page keeps room under its form for the notice only while the notice is
// up, as tall as it really is -- not a fixed 96px that stayed after it closed.
const VAR = '--seen-consent-h';
const height = () => document.documentElement.style.getPropertyValue(VAR);

beforeEach(() => {
  localStorage.clear();
  document.documentElement.style.removeProperty(VAR);
  vi.stubGlobal('ResizeObserver', class { constructor(private cb: () => void) {} observe() { this.cb(); } disconnect() {} });
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ height: 88 } as DOMRect);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it('while it shows, the page knows its height; closed, the room is 0', () => {
  render(<ConsentBanner />);
  expect(height()).toBe('88px');
  fireEvent.click(screen.getByRole('button', { name: 'تمام' }));
  expect(screen.queryByRole('region')).toBeNull();
  expect(height()).toBe('0px');
});

it('a visitor who already chose gets no room at all', () => {
  localStorage.setItem('seen_consent', JSON.stringify({ version: '2026-12-07', at: new Date().toISOString(), choice: { analytics: false, marketing: false } }));
  render(<ConsentBanner />);
  expect(screen.queryByRole('region')).toBeNull();
  expect(height()).toBe('0px');
});

it('leaving the page takes the room away too', () => {
  const { unmount } = render(<ConsentBanner />);
  expect(height()).toBe('88px');
  unmount();
  expect(height()).toBe('0px');
});
