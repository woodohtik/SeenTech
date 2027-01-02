// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

const recoverFromStaleBuild = vi.fn().mockResolvedValue(undefined);
vi.mock('./chunkRecovery', async (orig) => ({ ...(await orig<typeof import('./chunkRecovery')>()), recoverFromStaleBuild: () => recoverFromStaleBuild() }));
vi.mock('./logger', () => ({ logError: vi.fn() }));
import ErrorBoundary from '../components/ErrorBoundary';
import { optionalLazy } from './optionalLazy';

// Golden 11, 1 January 2027: the assistant button's file was dropped once, the
// whole page loaded again, and the «جديد» window the user had open was gone.
const missing = () => new Error('Failed to fetch dynamically imported module: http://localhost:3000/assets/SeenAIFab-x.js');
const Button = () => <button>المساعد</button>;
const page = (Part: React.ComponentType) => render(
  <div><p>الصفحة</p><ErrorBoundary variant="inline"><React.Suspense fallback={null}><Part /></React.Suspense></ErrorBoundary></div>);
const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

beforeEach(() => {
  vi.useFakeTimers(); sessionStorage.clear(); recoverFromStaleBuild.mockClear();
  vi.spyOn(console, 'warn').mockImplementation(() => {}); vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

describe('optionalLazy', () => {
  it('a file dropped once: the page stays, and the part comes by itself', async () => {
    const load = vi.fn().mockRejectedValueOnce(missing()).mockResolvedValue({ default: Button });
    page(optionalLazy(load, load));
    await pass(0);
    expect(screen.getByText('الصفحة')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
    await pass(3_000);
    expect(screen.getByRole('button', { name: 'المساعد' })).toBeTruthy();
    expect(recoverFromStaleBuild).not.toHaveBeenCalled();
  });
  // Golden 51, 2 January 2027: some Chromes keep a failed file as failed, and never ask for the same address again.
  it('asks again under a new address when the browser keeps the old one as failed', async () => {
    const load = vi.fn().mockRejectedValue(missing());
    const again = vi.fn().mockResolvedValue({ default: Button });
    page(optionalLazy(load, again));
    await pass(3_000);
    expect(again).toHaveBeenCalledWith('http://localhost:3000/assets/SeenAIFab-x.js?again=1');
    expect(screen.getByRole('button', { name: 'المساعد' })).toBeTruthy();
  });
  it('a file that never comes: nothing in its place, no reload, no endless asking', async () => {
    const load = vi.fn().mockRejectedValue(missing());
    page(optionalLazy(load, load));
    await pass(10 * 60_000);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText('الصفحة')).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(3);
    expect(recoverFromStaleBuild).not.toHaveBeenCalled();
  });
  it('a real fault in the code is not hidden: it reaches the boundary', async () => {
    page(optionalLazy(vi.fn().mockRejectedValue(new Error('x is not a function'))));
    await pass(0);
    expect(screen.queryByText('الصفحة')).toBeTruthy();
    expect(screen.getAllByRole('button').length).toBeGreaterThan(0);
  });
  it("the layout's assistant button uses it", () => {
    expect(readFileSync('src/components/Layout.tsx', 'utf8')).toMatch(/const SeenAIFab = optionalLazy\(/);
  });
});
