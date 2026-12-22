// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import ar from '../i18n/locales/ar.json';

// seen-splash-pickers-style-groups-google-signup-task.md, phase 5: «إنشاء حساب
// جديد» has Google's button too, above the fields with «أو» under it.
const signInWithIdToken = vi.fn();
const signOut = vi.fn(async () => ({}));
// Any table read: nothing found; any write: fine.
const chain = (): any => {
  const q: any = {};
  for (const m of ['select', 'eq', 'or', 'limit', 'order', 'in']) q[m] = () => q;
  q.maybeSingle = async () => ({ data: null, error: null });
  q.upsert = async () => ({ error: null });
  q.insert = async () => ({ error: null });
  q.then = (ok: (v: unknown) => unknown) => ok({ data: [], error: null });
  return q;
};
vi.mock('../lib/supabase/client', () => ({
  supabase: { auth: { signInWithIdToken: (...a: unknown[]) => signInWithIdToken(...a), signOut: () => signOut(), signInWithPassword: vi.fn() }, from: () => chain(), rpc: async () => ({ error: null }) },
}));
vi.mock('../lib/actingSession', () => ({ endActingSession: vi.fn(async () => {}) }));
vi.mock('../lib/logger', () => ({ logError: vi.fn() }));
vi.mock('./BuildStamp', () => ({ default: () => null }));
vi.mock('./Branding', () => ({ default: () => null }));
vi.mock('./LoginHeroDecor', () => ({ default: () => null }));
vi.mock('../services/referralService', () => ({ recordReferralOnSignup: vi.fn() }));
vi.mock('../services/partnerReferralService', () => ({ recordReferralOnPartnerSignup: vi.fn() }));
// seen-trial-skip-setup-task.md: the activity pills read the activity list (a read, not a send).
vi.mock('../services/verticalService', () => ({ DEFAULT_VERTICAL: 'mens_tailoring', listVerticals: async () => [{ key: 'mens_tailoring', name_ar: 'خياطة رجالية', readiness: 'ready' }] }));

import Login from './Login';
import { resetGoogleButtonForTests } from './auth/GoogleButton';

const initialize = vi.fn();
const renderButton = vi.fn();

beforeAll(async () => {
  await i18n.use(initReactI18next).init({ lng: 'ar', resources: { ar: { translation: ar } }, interpolation: { escapeValue: false } });
});
beforeEach(() => {
  resetGoogleButtonForTests();
  initialize.mockClear(); renderButton.mockClear(); signInWithIdToken.mockReset(); signOut.mockClear();
  (window as any).google = { accounts: { id: { initialize, renderButton } } };
  localStorage.clear();
});
afterEach(() => { cleanup(); vi.unstubAllEnvs(); delete (window as any).google; });

const openRegister = () => render(<MemoryRouter initialEntries={['/login?view=register']}><Login /></MemoryRouter>);

describe('creating an account with Google', () => {
  it("the sign-up form: Google's button (in Arabic) above the fields, «أو» under it", () => {
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'cid');
    openRegister();
    const call = renderButton.mock.calls.find((c) => c[1].text === 'signup_with');
    expect(call?.[1]).toMatchObject({ text: 'signup_with', locale: 'ar' });
    const divider = screen.getByText(ar.login.or);
    const name = screen.getByPlaceholderText(ar.login.full_name);
    // The button's box, then «أو», then the first field.
    expect(call![0].compareDocumentPosition(divider) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(divider.compareDocumentPosition(name) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('no Google client id: no button, no «أو», and no red message for a new customer', () => {
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '');
    openRegister();
    expect(renderButton).not.toHaveBeenCalled();
    expect(screen.queryByText(ar.login.or)).toBeNull();
    expect(screen.queryByText(ar.login.google_unconfigured)).toBeNull();
  });

  it('a Google account with no shop: the form filled and locked, no password, no button -- «استخدم بريداً آخر» undoes it', async () => {
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'cid');
    signInWithIdToken.mockResolvedValue({ data: { user: { id: 'u1', email: 'new@gmail.test', user_metadata: { full_name: 'سلمان' } } }, error: null });
    openRegister();
    expect(screen.getByPlaceholderText('••••••••')).toBeTruthy();
    await act(async () => { await initialize.mock.calls[0][0].callback({ credential: 'tok' }); });

    await waitFor(() => expect(screen.getByText(ar.login.google_verified)).toBeTruthy());
    expect((screen.getByPlaceholderText('example@mail.com') as HTMLInputElement).value).toBe('new@gmail.test');
    expect((screen.getByPlaceholderText(ar.login.full_name) as HTMLInputElement).value).toBe('سلمان');
    expect(screen.queryByPlaceholderText('••••••••')).toBeNull();
    expect(screen.queryByText(ar.login.or)).toBeNull();
    // The phone and the terms stay required.
    expect((screen.getByPlaceholderText('05xxxxxxxx') as HTMLInputElement).required).toBe(true);
    // The same box as with a password: not ticked for them, required, with the three texts
    // (seen-trust-compliance-task.md, phase 4; the final texts' section 6).
    const box = screen.getByRole('checkbox') as HTMLInputElement;
    expect(box.checked).toBe(false);
    expect(box.required).toBe(true);
    const label = box.closest('label')!;
    expect(label.textContent).toBe('أوافق على شروط الاستخدام، واطّلعت على سياسة الخصوصية وسياسة الاسترجاع');
    expect(Array.from(label.querySelectorAll('a')).map((x) => x.getAttribute('href'))).toEqual(['/terms', '/privacy', '/refund']);

    fireEvent.click(screen.getByRole('button', { name: ar.login.use_other_email }));
    await waitFor(() => expect(screen.getByPlaceholderText('••••••••')).toBeTruthy());
    expect(signOut).toHaveBeenCalled();
    expect(localStorage.getItem('is_registering')).toBeNull();
    expect((screen.getByPlaceholderText('example@mail.com') as HTMLInputElement).value).toBe('');
    expect(screen.queryByText(ar.login.google_verified)).toBeNull();
    expect(screen.getByText(ar.login.or)).toBeTruthy();
  });

  it('the sign-in form keeps its button (continue_with) and its message when Google is not set up', () => {
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '');
    render(<MemoryRouter initialEntries={['/login']}><Login /></MemoryRouter>);
    expect(screen.getByText(ar.login.google_unconfigured)).toBeTruthy();
  });
});
