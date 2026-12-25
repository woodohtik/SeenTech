// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
afterEach(cleanup);

const state = { setupPending: true, isOwner: true, hasOrders: true, role: 'owner' };
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));
vi.mock('../../hooks/useSetupState', () => ({
  useSetupState: () => ({ needsOnboarding: false, setupPending: state.setupPending, subscribedSetup: false, isOwner: state.isOwner }),
}));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ userRole: state.role, onboardingStep: 1 }) }));
vi.mock('../../hooks/useShopHasOrders', () => ({ useShopHasOrders: () => state.hasOrders }));
vi.mock('../SetupChecklistBar', () => ({ default: () => <div data-testid="checklist" /> }));
vi.mock('../SubscriptionExpiryBanner', () => ({ default: () => <div data-testid="expiry" /> }));

import ShellTopBars from './ShellTopBars';
import { setShowcaseShop } from '../../lib/showcaseShop';

function Where() {
  return <div data-testid="where">{useLocation().pathname}</div>;
}

function show(props: Partial<React.ComponentProps<typeof ShellTopBars>> = {}) {
  return render(
    <MemoryRouter initialEntries={['/orders']}>
      <ShellTopBars tenantId="t1" hidden={false} showChecklist canViewBilling hasPermission={() => true} {...props} />
      <Routes><Route path="*" element={<Where />} /></Routes>
    </MemoryRouter>,
  );
}

describe('ShellTopBars (seen-trial-skip-setup-task.md, phase 4)', () => {
  beforeEach(() => Object.assign(state, { setupPending: true, isOwner: true, hasOrders: true, role: 'owner' }));

  it('setup unfinished, after the first order: the setup bar, not the quick-start one', () => {
    show();
    expect(document.querySelector('[data-setup-pending="trial"]')).toBeTruthy();
    expect(screen.queryByTestId('checklist')).toBeNull();
    expect(screen.getByTestId('expiry')).toBeTruthy();
  });

  it('«أكمل الآن» opens /setup', () => {
    show();
    fireEvent.click(screen.getByRole('button', { name: 'setup_pending.act' }));
    expect(screen.getByTestId('where').textContent).toBe('/setup');
  });

  it('before the first order: no setup bar (and no quick-start bar while the setup is unfinished)', () => {
    state.hasOrders = false;
    show();
    expect(document.querySelector('[data-setup-pending]')).toBeNull();
    expect(screen.queryByTestId('checklist')).toBeNull();
  });

  it('a manager sees it, without the button', () => {
    Object.assign(state, { isOwner: false, role: 'admin' });
    show();
    expect(document.querySelector('[data-setup-pending="trial"]')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'setup_pending.act' })).toBeNull();
  });

  it('other staff do not', () => {
    Object.assign(state, { isOwner: false, role: 'cashier' });
    show();
    expect(document.querySelector('[data-setup-pending]')).toBeNull();
  });

  it('setup finished: the quick-start bar is back, as before', () => {
    state.setupPending = false;
    show();
    expect(document.querySelector('[data-setup-pending]')).toBeNull();
    expect(screen.getByTestId('checklist')).toBeTruthy();
  });

  it('«محل عرض» (seen-showcase-shop-task.md): no setup bar, no quick start, no subscription warning', () => {
    setShowcaseShop(true);
    try {
      show();
      expect(document.querySelector('[data-setup-pending]')).toBeNull();
      expect(screen.queryByTestId('checklist')).toBeNull();
      expect(screen.queryByTestId('expiry')).toBeNull();
      state.setupPending = false;
      show();
      expect(screen.queryByTestId('checklist')).toBeNull();
    } finally {
      setShowcaseShop(false);
    }
  });

  it('hidden (the order page, the super admin): nothing', () => {
    show({ hidden: true });
    expect(document.querySelector('[data-setup-pending]')).toBeNull();
    expect(screen.queryByTestId('expiry')).toBeNull();
  });
});
