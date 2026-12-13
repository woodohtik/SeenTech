// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

// seen-role-readings-gaps-task.md, phase 1: the bell moved from the old owner page.
const chain: any = new Proxy({}, {
  get: (_t, k) => (k === 'then'
    ? (ok: (v: unknown) => void) => ok({ data: [{ id: 'n1', title: 'جديد', message: 'رسالة', type: 'order', status: 'unread', created_at: '2026-12-10T10:00:00Z', metadata: {} }], error: null })
    : () => chain),
});
vi.mock('../../../lib/supabase/client', () => ({
  supabase: {
    rpc: () => Promise.resolve({ data: [], error: null }),
    from: () => chain,
    channel: () => ({ on: function on() { return this; }, subscribe: function subscribe() { return this; } }),
    removeChannel: () => undefined,
  },
}));
vi.mock('react-router-dom', () => ({ useNavigate: () => () => undefined }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));
vi.mock('../../../utils/notificationText', () => ({ notificationText: (n: any) => ({ title: n.title, message: n.message }), notificationRecord: () => ({}) }));

import { NotificationsBell } from './NotificationsBell';
afterEach(() => cleanup());

test('opens on the bell, closes on Esc and on a tap outside', async () => {
  render(<div><NotificationsBell tenantId="T" /><p>outside</p></div>);
  await act(async () => { await Promise.resolve(); });
  const bell = screen.getByRole('button', { name: 'dashboard.notifications' });
  fireEvent.click(bell);
  expect(await screen.findByText('جديد')).toBeTruthy();
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(bell.getAttribute('aria-expanded')).toBe('false');
  fireEvent.click(bell);
  expect(bell.getAttribute('aria-expanded')).toBe('true');
  fireEvent.pointerDown(screen.getByText('outside'));
  expect(bell.getAttribute('aria-expanded')).toBe('false');
});
