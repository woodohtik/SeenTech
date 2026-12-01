// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) => (o ? `${k}|${Object.entries(o).map(([a, b]) => `${a}=${b}`).join(',')}` : k),
    i18n: { language: 'ar', dir: () => 'rtl', t: (k: string) => k },
  }),
}));
vi.mock('../../utils/whatsapp', () => ({ openWhatsApp: vi.fn() }));

import ReferralDashboard, { type ReferralDashboardProps } from './ReferralDashboard';

// seen-referral-program-fix-unify-task.md, phase 3: one page for a shop and
// a partner.
const props = (over: Partial<ReferralDashboardProps> = {}): ReferralDashboardProps => ({
  title: 'T', description: 'D', loading: false,
  settings: { enabled: true, rewardPerReferral: 300, minWithdrawal: 1000 },
  wallet: { balance: 1000, total_earned: 1300 },
  link: 'https://seentech.io/?ref=S4D5F40',
  referrals: [
    { id: 'r1', status: 'credited', reward_amount: 300, created_at: '2026-11-01T10:00:00Z', qualified_until: null, shopName: 'محل الضيف' },
    { id: 'r2', status: 'pending', reward_amount: 300, created_at: '2026-11-25T10:00:00Z', qualified_until: '2099-01-01T00:00:00Z', shopName: null },
  ],
  withdrawals: [{ id: 'w1', status: 'rejected', amount: 1000, requested_at: '2026-11-20T10:00:00Z' }],
  onRequestWithdrawal: vi.fn(async () => undefined),
  ...over,
});

let writeText: ReturnType<typeof vi.fn>;
beforeEach(() => {
  writeText = vi.fn(async () => undefined);
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
});
afterEach(cleanup);

describe('ReferralDashboard', () => {
  it('«copied» only after copying; the hint says what a referral earns', async () => {
    render(<ReferralDashboard {...props()} />);
    expect(screen.queryByText('referral_dashboard.copied')).toBeNull();
    expect(screen.getByText('referral_dashboard.link_hint|reward=300')).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'referral_dashboard.copy' })); });
    expect(writeText).toHaveBeenCalledWith('https://seentech.io/?ref=S4D5F40');
    expect(screen.getByText('referral_dashboard.copied')).toBeTruthy();
  });

  it('the whole link is in its field, on its own line', () => {
    render(<ReferralDashboard {...props()} />);
    expect((screen.getByLabelText('referral_dashboard.your_link') as HTMLInputElement).value).toBe('https://seentech.io/?ref=S4D5F40');
  });

  it('a balance of exactly the minimum may be withdrawn; under it not', () => {
    const { rerender } = render(<ReferralDashboard {...props()} />);
    expect((screen.getByRole('button', { name: 'referral_dashboard.request_transfer' }) as HTMLButtonElement).disabled).toBe(false);
    rerender(<ReferralDashboard {...props({ wallet: { balance: 999, total_earned: 999 } })} />);
    expect((screen.getByRole('button', { name: 'referral_dashboard.request_transfer' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText('referral_dashboard.remaining_to_withdraw|amount=1')).toBeTruthy();
  });

  it('the referrals with the shop\'s name, the summary and the withdrawals', () => {
    render(<ReferralDashboard {...props()} />);
    expect(screen.getByText('محل الضيف')).toBeTruthy();
    expect(screen.getByText('referral_dashboard.unnamed_shop')).toBeTruthy();
    expect(screen.getByText('referral_dashboard.subscribed')).toBeTruthy();
    expect(screen.getByText('referral_dashboard.withdrawal.rejected')).toBeTruthy();
  });

  it('a paused program says so and its link cannot be shared', () => {
    render(<ReferralDashboard {...props({ settings: { enabled: false, rewardPerReferral: 300, minWithdrawal: 1000 } })} />);
    expect(screen.getByRole('status').textContent).toBe('referral_dashboard.program_disabled_notice');
    expect((screen.getByRole('button', { name: 'referral_dashboard.copy' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('the transfer request is checked, then sent with the IBAN cleaned', async () => {
    const onRequestWithdrawal = vi.fn(async () => undefined);
    render(<ReferralDashboard {...props({ onRequestWithdrawal })} />);
    fireEvent.click(screen.getByRole('button', { name: 'referral_dashboard.request_transfer' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(screen.getByRole('button', { name: 'referral_dashboard.send_request' }));
    expect((await screen.findByRole('alert')).textContent).toContain('referral_dashboard.invalid_iban');
    fireEvent.change(dialog.querySelector('input[autocomplete="name"]')!, { target: { value: 'فلان' } });
    fireEvent.change(dialog.querySelector('input[dir="ltr"].font-mono')!, { target: { value: 'sa03 8000 0000 6080 1016 7519' } });
    fireEvent.click(screen.getByRole('button', { name: 'referral_dashboard.send_request' }));
    await waitFor(() => expect(onRequestWithdrawal).toHaveBeenCalledWith(1000, 'SA0380000000608010167519', 'فلان'));
  });

  it('loading: its own shape, no lists yet', () => {
    const { container } = render(<ReferralDashboard {...props({ loading: true })} />);
    expect(container.querySelector('[aria-busy="true"]')).toBeTruthy();
    expect(screen.queryByText('محل الضيف')).toBeNull();
  });
});
