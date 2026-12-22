// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
afterEach(cleanup);

// seen-trial-skip-setup-task.md, phase 5: the setup screen as «أكمل الآن» opens it (optional, with
// «لاحقاً») and as a subscribed shop must finish it (required, the orange bar, no «لاحقاً»).
vi.mock('react-i18next', () => ({ initReactI18next: { type: '3rdParty', init: () => {} }, useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar', changeLanguage: () => {} } }) }));
vi.mock('motion/react', () => ({
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  motion: { div: ({ children, initial, animate, exit, ...rest }: any) => <div {...rest}>{children}</div> },
}));
vi.mock('../contexts/ToastContext', () => ({ useToast: () => ({ success: vi.fn(), handleError: vi.fn(), error: vi.fn() }) }));
const auth = {
  user: { id: 'u1', phone: '' },
  logout: vi.fn(),
  currentUserStaff: { tenant: { name: 'سالم المالك', phone: '+966500000001', vertical: 'mens_tailoring' } },
};
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../lib/supabase/client', () => ({ supabase: { auth: { getSession: async () => ({ data: { session: null } }) }, rpc: vi.fn(), from: vi.fn() } }));
vi.mock('../services/verticalService', () => ({
  DEFAULT_VERTICAL: 'mens_tailoring',
  listVerticals: async () => [
    { key: 'mens_tailoring', name_ar: 'خياطة رجالية', readiness: 'ready' },
    { key: 'womens_tailoring', name_ar: 'خياطة نسائية', readiness: 'coming_soon' },
  ],
}));
vi.mock('./onboarding/OnboardingMap', () => ({ OnboardingMap: () => null }));
vi.mock('../hooks/useShopHasOrders', () => ({ useShopHasOrders: () => false }));

import Onboarding from './Onboarding';

function Where() {
  return <div data-testid="where">{useLocation().pathname}</div>;
}

function show(el: React.ReactElement, path = '/setup') {
  return render(
    <MemoryRouter initialEntries={['/orders', path]} initialIndex={1}>
      <Routes>
        <Route path={path} element={el} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('Onboarding modes', () => {
  beforeEach(() => localStorage.clear());

  it('optional: «لاحقاً» takes the owner back where they were', async () => {
    show(<Onboarding mode="optional" />);
    fireEvent.click(screen.getByRole('button', { name: 'setup_pending.later' }));
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/orders'));
  });

  it('optional: filled with what the shop has; the activity is shown, not chosen', async () => {
    show(<Onboarding mode="optional" />);
    expect((document.getElementById('onboarding-shopName') as HTMLInputElement).value).toBe('سالم المالك');
    expect((document.getElementById('onboarding-phone') as HTMLInputElement).value).toBe('+966500000001');
    await waitFor(() => expect(screen.getByTestId('onboarding-vertical-locked').textContent).toContain('خياطة رجالية'));
    expect(screen.queryByTestId('onboarding-vertical-select')).toBeNull();
  });

  it('optional, the activity not saved at sign-up: it is chosen as before', async () => {
    localStorage.setItem('seen.trialVerticalUnsaved', 'mens_tailoring');
    show(<Onboarding mode="optional" />);
    await waitFor(() => expect(screen.getByTestId('onboarding-vertical-select')).toBeTruthy());
    expect(screen.queryByTestId('onboarding-vertical-locked')).toBeNull();
  });

  it('required after subscribing: the orange bar, no «لاحقاً», signing out still there', () => {
    show(<Onboarding subscribed />, '/onboarding');
    expect(document.querySelector('[data-setup-pending="required"]')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'setup_pending.later' })).toBeNull();
    expect(screen.getByRole('button', { name: /common.logout_from_account/ })).toBeTruthy();
  });

  it('required without a subscription (no shop yet): as before, no bar', () => {
    show(<Onboarding />, '/onboarding');
    expect(document.querySelector('[data-setup-pending]')).toBeNull();
    expect(screen.queryByRole('button', { name: 'setup_pending.later' })).toBeNull();
  });
});
