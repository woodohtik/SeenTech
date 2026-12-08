// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar', dir: () => 'rtl' } }) }));
const navigate = vi.fn();
vi.mock('react-router-dom', () => ({ useNavigate: () => navigate }));
const signUp = vi.fn(async (..._a: unknown[]) => ({ data: { user: { id: 'u1' } }, error: null }));
vi.mock('../../lib/supabase/client', () => ({ supabase: { auth: { signUp: (...a: unknown[]) => signUp(...a), signInWithPassword: vi.fn() }, from: vi.fn() } }));
const registerReferralPartner = vi.fn(async (..._a: unknown[]) => 'p1');
const acceptPartnerLegalTerms = vi.fn(async () => {});
vi.mock('../../services/partnerReferralService', () => ({
  registerReferralPartner: (...a: unknown[]) => registerReferralPartner(...a),
  ensurePartnerReferralCode: vi.fn(async () => 'PAAAAA1'),
  acceptPartnerLegalTerms: () => acceptPartnerLegalTerms(),
}));

import PartnerLogin from './PartnerLogin';

// seen-referral-program-fix-unify-task.md, phase 4: the partner signs up as
// a shop owner does -- the same password rule and meter, and the terms.
beforeEach(() => { signUp.mockClear(); registerReferralPartner.mockClear(); acceptPartnerLegalTerms.mockClear(); });
afterEach(cleanup);

function openRegister() {
  render(<PartnerLogin />);
  fireEvent.click(screen.getByRole('button', { name: 'partner_login.create_account' }));
  fireEvent.change(screen.getByLabelText(/^partner_login.name/), { target: { value: 'شريك' } });
  fireEvent.change(screen.getByLabelText(/^partner_login.email/), { target: { value: 'p@example.invalid' } });
}

describe('PartnerLogin sign-up', () => {
  it('a password under the shop owner\'s rule is refused', async () => {
    openRegister();
    fireEvent.change(screen.getByLabelText(/^partner_login.password/), { target: { value: 'abc123' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.submit(screen.getByRole('button', { name: 'partner_login.register_button' }).closest('form')!);
    expect((await screen.findByRole('alert')).textContent).toBe('login.errors.weak_password');
    expect(signUp).not.toHaveBeenCalled();
  });

  it('the strength meter shows while typing', () => {
    openRegister();
    fireEvent.change(screen.getByLabelText(/^partner_login.password/), { target: { value: 'Abcdef1!' } });
    expect(screen.getByText('login.strength.strong')).toBeTruthy();
  });

  it('no account without accepting the terms and privacy policy', async () => {
    openRegister();
    fireEvent.change(screen.getByLabelText(/^partner_login.password/), { target: { value: 'abcd1234' } });
    fireEvent.submit(screen.getByRole('button', { name: 'partner_login.register_button' }).closest('form')!);
    expect((await screen.findByRole('alert')).textContent).toBe('login.errors.accept_terms_required');
    expect(signUp).not.toHaveBeenCalled();
    expect(acceptPartnerLegalTerms).not.toHaveBeenCalled();
  });

  it('a good password and the terms: the account is made', async () => {
    openRegister();
    fireEvent.change(screen.getByLabelText(/^partner_login.password/), { target: { value: 'abcd1234' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.submit(screen.getByRole('button', { name: 'partner_login.register_button' }).closest('form')!);
    await waitFor(() => expect(registerReferralPartner).toHaveBeenCalledWith('شريك', 'p@example.invalid', null));
    expect(navigate).toHaveBeenCalledWith('/partner/referrals');
    // seen-legal-final-decisions-2026-12-07.md, phase 2: the partner's agreement is recorded, as a shop owner's is.
    expect(acceptPartnerLegalTerms).toHaveBeenCalledTimes(1);
  });
});
