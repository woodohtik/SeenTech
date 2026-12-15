// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { DesktopOnly, PhoneOnly } from './ShellOnly';
import { PHONE_SHELL_QUERY } from '../../lib/usePhoneShell';

// seen-mobile-first-task.md: the phone's pieces and the desktop's are never both on the page. Hidden by CSS
// only, the other side's copy stayed in it: a click on «إنشاء طلب جديد» found the phone's hidden one first,
// and the same ids, names and words were there twice (golden 03, 05, 11, 13, 16 failed on it).

/** A window this wide; `resize` makes it another width, as turning a tablet does. */
function windowOf(width: number) {
  const listeners = new Set<() => void>();
  let w = width;
  vi.stubGlobal('matchMedia', vi.fn((query: string) => ({
    media: query,
    get matches() { return query === PHONE_SHELL_QUERY && w < 1024; },
    addEventListener: (_: string, fn: () => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
  })));
  return { resize: (next: number) => act(() => { w = next; for (const fn of listeners) fn(); }) };
}

const page = () => render(<><PhoneOnly><p>phone</p></PhoneOnly><DesktopOnly><p>desktop</p></DesktopOnly></>);
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('one shell at a time', () => {
  it('a computer (1280): the desktop\'s pieces only', () => {
    windowOf(1280);
    page();
    expect(screen.getByText('desktop')).toBeTruthy();
    expect(screen.queryByText('phone')).toBeNull();
  });

  it('a phone (390), and a tablet just under 1024: the phone\'s only', () => {
    windowOf(390);
    page();
    expect(screen.getByText('phone')).toBeTruthy();
    expect(screen.queryByText('desktop')).toBeNull();
    cleanup();
    windowOf(1023);
    page();
    expect(screen.queryByText('desktop')).toBeNull();
  });

  it('the window crossing 1024 swaps them', () => {
    const { resize } = windowOf(1280);
    page();
    resize(800);
    expect(screen.getByText('phone')).toBeTruthy();
    expect(screen.queryByText('desktop')).toBeNull();
    resize(1024);
    expect(screen.getByText('desktop')).toBeTruthy();
    expect(screen.queryByText('phone')).toBeNull();
  });

  it('with no matchMedia (the unit tests\' jsdom): both, as the CSS alone would', () => {
    vi.stubGlobal('matchMedia', undefined);
    page();
    expect(screen.getByText('phone')).toBeTruthy();
    expect(screen.getByText('desktop')).toBeTruthy();
  });
});
