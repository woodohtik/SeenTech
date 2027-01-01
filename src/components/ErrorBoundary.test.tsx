// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from 'i18next';
import ar from '../i18n/locales/ar.json';

const recoverFromStaleBuild = vi.fn().mockResolvedValue(undefined);
const hardRecover = vi.fn().mockResolvedValue(undefined);
vi.mock('../lib/chunkRecovery', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/chunkRecovery')>()),
  recoverFromStaleBuild: () => recoverFromStaleBuild(),
  hardRecover: () => hardRecover(),
}));
vi.mock('../lib/logger', () => ({ logError: vi.fn() }));

import ErrorBoundary from './ErrorBoundary';

// seen-update-delivery-fix-task.md, phase 0.5: a missing code file reloads the
// page once at most; then a calm screen with one button -- never a loop.

beforeAll(async () => {
  await i18n.init({ lng: 'ar', resources: { ar: { translation: ar } } });
});
beforeEach(() => {
  sessionStorage.clear();
  recoverFromStaleBuild.mockClear();
  hardRecover.mockClear();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function MissingChunk(): React.ReactElement {
  throw new Error('Failed to fetch dynamically imported module: https://www.seentech.io/assets/CartesianChart-old.js');
}

describe('ErrorBoundary: a page whose code file is missing', () => {
  it('tries one automatic recovery, then shows the "updating" screen instead of reloading again', () => {
    const first = render(<ErrorBoundary><MissingChunk /></ErrorBoundary>);
    expect(recoverFromStaleBuild).toHaveBeenCalledTimes(1);
    first.unmount();

    // The page came back on the same old build and failed again, within the minute.
    render(<ErrorBoundary><MissingChunk /></ErrorBoundary>);
    expect(recoverFromStaleBuild).toHaveBeenCalledTimes(1);
    expect(screen.getByText('نحدّث النظام')).toBeTruthy();
    const button = screen.getByRole('button', { name: 'تحديث' });
    expect(screen.getAllByRole('button')).toHaveLength(1);
    fireEvent.click(button);
    expect(hardRecover).toHaveBeenCalledTimes(1);
  });

  it('the guard covers the whole app: a chart on another page after a reload does not reload again', () => {
    render(<ErrorBoundary variant="inline"><MissingChunk /></ErrorBoundary>);
    cleanup();
    render(<ErrorBoundary variant="inline"><MissingChunk /></ErrorBoundary>);
    expect(recoverFromStaleBuild).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'تحديث' })).toBeTruthy();
  });

  it('offline, it never reloads: the code cannot be fetched anyway', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    render(<ErrorBoundary><MissingChunk /></ErrorBoundary>);
    expect(recoverFromStaleBuild).not.toHaveBeenCalled();
  });
});

// seen-state-screens-task.md: the full screens carry the scene; the small card in its place is as it was.
describe('ErrorBoundary: the full screens', () => {
  const at = () => document.querySelector('[data-state-scene]')?.getAttribute('data-state-scene');
  function Boom({ message = 'boom' }: { message?: string }): React.ReactElement { throw new Error(message); }

  it('a new version, and updating', () => {
    render(<ErrorBoundary><MissingChunk /></ErrorBoundary>);
    expect(at()).toBe('updating');
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    cleanup();
    render(<ErrorBoundary><MissingChunk /></ErrorBoundary>);
    expect(at()).toBe('updating');
    expect(screen.getByRole('button', { name: 'تحديث' })).toBeTruthy();
  });

  it('the network is down: the words and the button, and no second error', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const second = vi.fn();
    process.on('unhandledRejection', second);
    render(<ErrorBoundary><MissingChunk /></ErrorBoundary>);
    expect(at()).toBe('offline');
    expect(screen.getByRole('heading', { level: 1 })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'العودة إلى نقطة البيع' })).toBeTruthy();
    await new Promise((r) => setTimeout(r, 50));
    process.off('unhandledRejection', second);
    expect(second).not.toHaveBeenCalled();
  });

  it('an unexpected error, with its number; and a permission error, with its words', () => {
    render(<ErrorBoundary><Boom /></ErrorBoundary>);
    expect(at()).toBe('error');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('صار خطأ عندنا');
    expect(document.querySelector('[data-error-id]')!.textContent).toMatch(/\d+/);
    expect(screen.getByRole('button', { name: 'تحديث النظام' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'العودة للرئيسية' })).toBeTruthy();
    cleanup();
    render(<ErrorBoundary><Boom message={JSON.stringify({ error: 'permission-denied' })} /></ErrorBoundary>);
    expect(at()).toBe('error');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('خطأ في الصلاحيات');
  });

  it('the card in its place has no scene', () => {
    render(<ErrorBoundary variant="inline"><Boom /></ErrorBoundary>);
    expect(at()).toBeUndefined();
    expect(screen.getByRole('button', { name: 'إعادة المحاولة' })).toBeTruthy();
  });
});
