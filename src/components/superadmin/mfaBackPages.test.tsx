// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));
let verify: (v: { error: null }) => void = () => {};
vi.mock('../../lib/supabase/client', () => ({
  supabase: {
    auth: {
      signOut: vi.fn(async () => ({ error: null })),
      mfa: {
        listFactors: vi.fn(async () => ({ data: { all: [{ id: 'f1', factor_type: 'totp', status: 'verified' }] }, error: null })),
        challengeAndVerify: vi.fn(() => new Promise((r) => { verify = r; })),
      },
    },
  },
}));
vi.mock('../../lib/actingSession', () => ({ endActingSession: vi.fn(async () => {}) }));
vi.mock('../TwoFactorSetup', () => ({ default: () => <div data-setup="" /> }));

import TwoFactorChallenge from '../TwoFactorChallenge';
import { MfaRequired } from './MfaGate';

afterEach(cleanup);

describe('«رجوع» on both two-step pages (seen-admin-mfa-back-task.md)', () => {
  it('the code\'s page: «رجوع» at the top, the old «تسجيل الخروج» gone, the cursor in the code', async () => {
    render(<TwoFactorChallenge onVerified={() => {}} />);
    const code = await screen.findByPlaceholderText('000000');
    expect(document.activeElement).toBe(code);
    expect(screen.getByRole('button', { name: 'saas.mfa_back_label' })).toBeEnabled();
    expect(screen.queryByText('saas.logout')).toBeNull();
    expect(screen.getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['saas.mfa_back_label', 'saas.mfa_challenge_submit']);
  });

  it('the code\'s page: «رجوع» is off while the code is checked', async () => {
    const onVerified = vi.fn();
    render(<TwoFactorChallenge onVerified={onVerified} />);
    fireEvent.change(await screen.findByPlaceholderText('000000'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: 'saas.mfa_challenge_submit' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'saas.mfa_back_label' })).toBeDisabled());
    verify({ error: null });
    await waitFor(() => expect(onVerified).toHaveBeenCalled());
  });

  it('the required setup page had no way out: now «رجوع», beside «تحديث الصفحة»', () => {
    render(<MfaRequired />);
    expect(screen.getByRole('button', { name: 'saas.mfa_back_label' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'saas.console.layout.reload' })).toBeInTheDocument();
  });
});
