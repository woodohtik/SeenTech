// @vitest-environment jsdom
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

// seen-readiness-fixes-task.md P5 (PLATFORM-02, PLATFORM-03).
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o?.date ? `${k}:${o.date}` : k), i18n: { language: 'ar' } }) }));
vi.mock('./BillingSettings', () => ({ default: ({ tenantId }: { tenantId: string }) => <div>billing for {tenantId}</div> }));
vi.mock('../lib/direction', () => ({ localeOf: () => 'en-GB' }));

import SubscriptionLockScreen from './SubscriptionLockScreen';

afterEach(cleanup);
const tenant = { id: 't1', name: 'محل', owner_uid: 'owner', is_trial: true, purge_at: '2026-12-20T00:00:00Z' };

describe('the lock screen', () => {
  // seen-subscription-page-redesign-task.md: the page itself, with the locked card and its button -- not a screen before it.
  it('shows the owner the subscription page, and a way to sign out', async () => {
    render(<SubscriptionLockScreen tenant={tenant} userId="owner" dir="rtl" onLogout={() => {}} />);
    expect(await screen.findByText('billing for t1')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'common.logout_from_account' })).toBeTruthy();
  });

  it('a staff member is told to ask the owner, and never sees the subscription page', () => {
    render(<SubscriptionLockScreen tenant={tenant} userId="cashier" dir="rtl" onLogout={() => {}} />);
    expect(screen.queryByText(/billing for/)).toBeNull();
    expect(screen.getByText('subscription.lock_ask_owner')).toBeTruthy();
  });

  // seen-legal-final-decisions-2026-12-07.md, decision 10: every locked shop, paid or trial,
  // is told until when its data is kept (90 days from the lock). The owner's is in the card (BillingSettings.test.tsx).
  it('a shop whose paid subscription ended is told until when its data is kept', () => {
    render(<SubscriptionLockScreen tenant={{ ...tenant, is_trial: false }} userId="cashier" dir="rtl" onLogout={() => {}} />);
    expect(screen.getByRole('alert').textContent).toContain('subscription.lock_purge_warning:20 December 2026');
  });

  it('a shop with no date yet is told nothing about a date', () => {
    render(<SubscriptionLockScreen tenant={{ ...tenant, purge_at: null }} userId="cashier" dir="rtl" onLogout={() => {}} />);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('a trial shop is told until when its data is kept; support is the platform address', () => {
    render(<SubscriptionLockScreen tenant={tenant} userId="cashier" dir="rtl" onLogout={() => {}} />);
    expect(screen.getByRole('alert').textContent).toContain('subscription.lock_purge_warning:20 December 2026');
    const mail = screen.getByRole('link', { name: 'subscription.lock_contact_support' }).getAttribute('href') || '';
    expect(mail.startsWith('mailto:info@seentech.io')).toBe(true);
    expect(mail).not.toContain('gmail');
  });
});
