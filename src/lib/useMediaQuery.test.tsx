// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { useMediaQuery } from './useMediaQuery';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function Probe({ query, fallback }: { query: string; fallback?: boolean }) {
  return <p data-testid="p">{String(useMediaQuery(query, fallback))}</p>;
}

// seen-quick-start-and-no-scroll-order-task.md, phase 3: the order page is two
// columns from 900px and two tabs under it -- one tree, chosen by the window.
describe('useMediaQuery', () => {
  it('follows the window, and stops listening when it leaves', () => {
    const listeners = new Set<() => void>();
    const list = {
      matches: false,
      addEventListener: (_: string, fn: () => void) => { listeners.add(fn); },
      removeEventListener: (_: string, fn: () => void) => { listeners.delete(fn); },
    };
    const matchMedia = vi.fn(() => list);
    vi.stubGlobal('matchMedia', matchMedia);
    const { unmount } = render(<Probe query="(min-width: 900px)" />);
    expect(matchMedia).toHaveBeenCalledWith('(min-width: 900px)');
    expect(screen.getByTestId('p').textContent).toBe('false');
    list.matches = true;
    act(() => { for (const fn of listeners) fn(); });
    expect(screen.getByTestId('p').textContent).toBe('true');
    unmount();
    expect(listeners.size).toBe(0);
  });

  it('where the browser has no matchMedia, the fallback', () => {
    vi.stubGlobal('matchMedia', undefined);
    const { unmount } = render(<Probe query="(min-width: 900px)" />);
    expect(screen.getByTestId('p').textContent).toBe('true');
    unmount();
    render(<Probe query="(min-width: 900px)" fallback={false} />);
    expect(screen.getByTestId('p').textContent).toBe('false');
  });
});
