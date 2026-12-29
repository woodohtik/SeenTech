// @vitest-environment jsdom
// seen-showcase-shop-task.md, question 4: «محل عرض» shows no days left -- not on the owner's home, not in the
// phone's «المزيد». An ordinary test shop on its trial still does.
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar', changeLanguage: vi.fn() } }) }));
// The owner's notice: under 3 days left. The badge in «المزيد»: more than 7 (the notice takes over below).
const inDays = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString();
const row = { id: 't1', plan_id: 'trial', subscription_status: 'trial', is_trial: true, trial_ends_at: inDays(2), created_at: new Date().toISOString() };
vi.mock('../lib/tenantRow', () => ({ readTenantRow: () => Promise.resolve({ data: { ...row }, error: null }) }));
vi.mock('../contexts/ThemeContext', () => ({ useTheme: () => ({ theme: 'light', setTheme: vi.fn() }) }));
vi.mock('./help/helpClipContext', () => ({ useHelpClipHost: () => null }));
vi.mock('./guide/FirstOrderGuideMenuItem', () => ({ default: () => null }));

import { SubscriptionNotice } from './home/owner/SubscriptionNotice';
import { MoreSheet } from './mobile/MoreSheet';
import { setShowcaseShop } from '../lib/showcaseShop';

const notice = () => render(
  <QueryClientProvider client={new QueryClient()}><SubscriptionNotice tenantId="t1" /></QueryClientProvider>,
);
const more = () => render(
  <MemoryRouter>
    <MoreSheet open onClose={vi.fn()} tenantId="t1" shopName="محل" sections={[]} person={{ name: 'م', role: 'owner' }} onLogout={vi.fn()} />
  </MemoryRouter>,
);

describe('the days left of the trial', () => {
  afterEach(() => { cleanup(); setShowcaseShop(false); row.trial_ends_at = inDays(2); });

  it('a test shop on its trial: the owner\'s notice and the badge in «المزيد», as before', async () => {
    notice();
    await waitFor(() => expect(screen.getByTestId('home-subscription-notice')).toBeTruthy());
    cleanup();
    row.trial_ends_at = inDays(80);
    more();
    await waitFor(() => expect(screen.getByText('subscription.trial_days_left')).toBeTruthy());
  });

  it('«محل عرض»: neither', async () => {
    setShowcaseShop(true);
    notice();
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByTestId('home-subscription-notice')).toBeNull();
    cleanup();
    row.trial_ends_at = inDays(80);
    more();
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByText('subscription.trial_days_left')).toBeNull();
  });
});
