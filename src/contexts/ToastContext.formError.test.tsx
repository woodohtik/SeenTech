// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

// seen-live-audit-round4-2026-12-03-task.md, T1 (founder question 4, default):
// «يرجى إكمال الحقول التالية للعميل: رقم الهاتف» stayed on the screen after the
// customer was added and the order saved. A form's own error goes once the
// next save succeeds; any other error stays until it is closed (round 1, T4).
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));
vi.mock('i18next', () => ({ default: { t: (k: string) => k } }));
vi.mock('../lib/logger', () => ({ logError: () => {} }));
vi.mock('../lib/whenIdle', () => ({ whenIdle: () => () => {} }));
vi.mock('../lib/direction', () => ({ useDirection: () => ({ dir: 'rtl' }) }));
vi.mock('./ToastMotionStack', async () => ({ default: (await import('./ToastStack')).ToastStaticStack }));

import { ToastProvider, useToast } from './ToastContext';

let api: ReturnType<typeof useToast>;
function Grab() { api = useToast(); return null; }
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

test('a form error goes when the next save succeeds; another error stays', async () => {
  render(<ToastProvider><Grab /></ToastProvider>);
  act(() => { api.formError('أكمل رقم الهاتف'); api.error('انقطع الاتصال'); });
  await act(async () => { await vi.advanceTimersByTimeAsync(100); });
  expect(screen.getByText('أكمل رقم الهاتف')).toBeTruthy();

  act(() => { api.success('تمت إضافة العميل'); });
  await act(async () => { await vi.advanceTimersByTimeAsync(100); });
  expect(screen.queryByText('أكمل رقم الهاتف')).toBeNull();
  expect(screen.getByText('انقطع الاتصال')).toBeTruthy();
});

test('a form error still stays until then', async () => {
  render(<ToastProvider><Grab /></ToastProvider>);
  act(() => { api.formError('أكمل رقم الهاتف'); });
  await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
  expect(screen.getByText('أكمل رقم الهاتف')).toBeTruthy();
});

// seen-order-invoice-partial-payment-task.md, phase 4: the form takes its own error away when it is fixed or left.
test('clearFormErrors takes the form errors away and leaves the others', async () => {
  render(<ToastProvider><Grab /></ToastProvider>);
  act(() => { api.formError('يرجى إكمال الحقول التالية: القماش'); api.error('انقطع الاتصال'); });
  await act(async () => { await vi.advanceTimersByTimeAsync(100); });
  act(() => { api.clearFormErrors(); });
  await act(async () => { await vi.advanceTimersByTimeAsync(100); });
  expect(screen.queryByText('يرجى إكمال الحقول التالية: القماش')).toBeNull();
  expect(screen.getByText('انقطع الاتصال')).toBeTruthy();
});
