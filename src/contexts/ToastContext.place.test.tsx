// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

// seen-full-live-audit-2026-12-02-task.md, T4: the error message sat on top of
// «إتمام الإعداد» and «تأكيد وإنشاء الطلب», and was gone in five seconds.
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));
vi.mock('i18next', () => ({ default: { t: (k: string) => k } }));
vi.mock('../lib/logger', () => ({ logError: () => {} }));
vi.mock('../lib/whenIdle', () => ({ whenIdle: () => () => {} }));
vi.mock('../lib/direction', () => ({ useDirection: () => ({ dir: 'rtl' }) }));
vi.mock('./ToastMotionStack', async () => ({ default: (await import('./ToastStack')).ToastStaticStack }));

import { ToastProvider, useToast } from './ToastContext';
import { TOAST_STACK_CLASS } from './ToastStack';

let api: ReturnType<typeof useToast>;
function Grab() { api = useToast(); return null; }
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

// seen-full-live-test-2026-12-13-task.md, ت6: at the top, the message then covered «تصدير Excel» and the other
// header buttons. Now at the bottom, in the middle, lifted over the forms' save bars (about 61px tall).
test('the messages sit at the bottom, in the middle, above the save bars -- not over the header buttons', () => {
  expect(TOAST_STACK_CLASS).not.toMatch(/\btop-/);
  expect(TOAST_STACK_CLASS).toMatch(/\bbottom-20\b/);
  expect(TOAST_STACK_CLASS).toMatch(/\binset-x-0\b/);
  expect(TOAST_STACK_CLASS).toMatch(/\bitems-center\b/);
});

test('an error stays until it is closed by hand; a success goes by itself', async () => {
  render(<ToastProvider><Grab /></ToastProvider>);
  act(() => { api.error('تعذر الحفظ'); api.success('تم الحفظ'); });
  await act(async () => { await vi.advanceTimersByTimeAsync(100); });
  expect(screen.getByText('تعذر الحفظ')).toBeTruthy();
  expect(screen.getByText('تم الحفظ')).toBeTruthy();

  await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
  expect(screen.queryByText('تم الحفظ')).toBeNull();
  expect(screen.getByText('تعذر الحفظ'), 'still there a minute later').toBeTruthy();

  act(() => { screen.getByRole('button', { name: 'common.close' }).click(); });
  expect(screen.queryByText('تعذر الحفظ')).toBeNull();
});

test('errors do not pile up: the newest four are kept', async () => {
  render(<ToastProvider><Grab /></ToastProvider>);
  act(() => { for (let i = 1; i <= 6; i++) api.error(`خطأ ${i}`); });
  await act(async () => { await vi.advanceTimersByTimeAsync(100); });
  expect(screen.queryByText('خطأ 1')).toBeNull();
  expect(screen.queryByText('خطأ 2')).toBeNull();
  expect(screen.getByText('خطأ 3')).toBeTruthy();
  expect(screen.getByText('خطأ 6')).toBeTruthy();
});
