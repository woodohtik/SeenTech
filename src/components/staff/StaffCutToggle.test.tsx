// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, expect, test, vi } from 'vitest';

// seen-reports-by-role-study.md, phase 4 (question 1): «يقص», set by the owner or admin.
let role = 'owner';
let canCut = false;
const updates: unknown[] = [];
vi.mock('../../lib/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: { can_cut: canCut }, error: null }) }) }),
      update: (v: unknown) => { updates.push(v); return { eq: () => Promise.resolve({ error: null }) }; },
    }),
  },
}));
vi.mock('../../contexts/StaffContext', () => ({ useStaff: () => ({ currentStaff: { id: 'me', role } }) }));
vi.mock('../../contexts/ToastContext', () => ({ useToast: () => ({ success: vi.fn(), handleError: vi.fn() }) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));

import { StaffCutToggle } from './StaffCutToggle';
afterEach(() => { cleanup(); updates.length = 0; });
const view = () => render(<QueryClientProvider client={new QueryClient()}><StaffCutToggle staffId="S1" /></QueryClientProvider>);

test('the owner switches «يقص» on', async () => {
  role = 'owner'; canCut = false;
  view();
  const sw = await screen.findByRole('switch', { name: 'staff.can_cut' });
  await waitFor(() => expect((sw as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(sw);
  await waitFor(() => expect(updates).toEqual([{ can_cut: true }]));
});

test('a manager sees it, cannot change it; nothing shown when it is off', async () => {
  role = 'manager'; canCut = true;
  view();
  const sw = await screen.findByRole('switch', { name: 'staff.can_cut' });
  await waitFor(() => expect(sw.getAttribute('aria-checked')).toBe('true'));
  expect((sw as HTMLButtonElement).disabled).toBe(true);
  cleanup();
  canCut = false;
  const { container } = view();
  await new Promise((r) => setTimeout(r, 20));
  expect(container.textContent).toBe('');
});
