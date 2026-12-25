// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import ar from '../i18n/locales/ar.json';

// seen-legacy-account-relink-task.md, phase 2: the old sign-in system's rows are linked right after
// signing in (link_legacy_identity), before the account check; «the email exists» (23505) on the
// users row is no longer passed over; an old platform admin gets the contact screen, not sign-up.
const signInWithIdToken = vi.fn();
const signInWithPassword = vi.fn();
const rpc = vi.fn();
const upsert = vi.fn();
let found: Record<string, unknown> = {};
const order: string[] = [];
const chain = (table: string): any => {
  const q: any = {};
  for (const m of ['select', 'eq', 'or', 'limit', 'order', 'in']) q[m] = () => q;
  q.maybeSingle = async () => { order.push(`read:${table}`); return { data: found[table] ?? null, error: null }; };
  q.upsert = (...a: unknown[]) => upsert(...a);
  q.insert = async () => ({ error: null });
  return q;
};
vi.mock('../lib/supabase/client', () => ({
  supabase: {
    auth: {
      signInWithIdToken: (...a: unknown[]) => signInWithIdToken(...a),
      signInWithPassword: (...a: unknown[]) => signInWithPassword(...a),
      signOut: vi.fn(async () => ({})),
    },
    from: (t: string) => chain(t),
    rpc: (name: string, ...a: unknown[]) => { order.push(`rpc:${name}`); return rpc(name, ...a); },
  },
}));
vi.mock('../lib/actingSession', () => ({ endActingSession: vi.fn(async () => {}) }));
vi.mock('../lib/logger', () => ({ logError: vi.fn() }));
vi.mock('./BuildStamp', () => ({ default: () => null }));
vi.mock('./Branding', () => ({ default: () => null }));
vi.mock('./LoginHeroDecor', () => ({ default: () => null }));
vi.mock('../services/referralService', () => ({ recordReferralOnSignup: vi.fn() }));
vi.mock('../services/partnerReferralService', () => ({ recordReferralOnPartnerSignup: vi.fn() }));
vi.mock('../services/verticalService', () => ({ DEFAULT_VERTICAL: 'mens_tailoring', listVerticals: async () => [{ key: 'mens_tailoring', name_ar: 'خياطة رجالية', readiness: 'ready' }] }));

import Login from './Login';
import { resetGoogleButtonForTests } from './auth/GoogleButton';

const initialize = vi.fn();
const OK = { status: 'ok', users_row: 'created', staff: 1, tenants: 0, requests: 0, legacy_admin: false };

beforeAll(async () => {
  await i18n.use(initReactI18next).init({ lng: 'ar', resources: { ar: { translation: ar } }, interpolation: { escapeValue: false } });
});
beforeEach(() => {
  resetGoogleButtonForTests();
  vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'cid');
  (window as any).google = { accounts: { id: { initialize, renderButton: vi.fn() } } };
  (window as any).refreshAuthData = vi.fn();
  initialize.mockClear(); signInWithIdToken.mockReset(); signInWithPassword.mockReset(); rpc.mockReset(); upsert.mockReset();
  found = {}; order.length = 0; localStorage.clear();
});
afterEach(() => { cleanup(); vi.unstubAllEnvs(); delete (window as any).google; delete (window as any).refreshAuthData; });

let path = '';
function Where() { path = useLocation().pathname + useLocation().search; return null; }
const open = () => render(
  <MemoryRouter initialEntries={['/login']}>
    <Routes><Route path="*" element={<><Login /><Where /></>} /></Routes>
  </MemoryRouter>,
);
const googleSignIn = async () => {
  signInWithIdToken.mockResolvedValue({ data: { user: { id: 'u-new', email: 'old.cashier@shop.test', user_metadata: { full_name: 'كاشير' } } }, error: null });
  open();
  await act(async () => { await initialize.mock.calls[0][0].callback({ credential: 'tok' }); });
};

describe('signing in with Google: the old account\'s rows', () => {
  it('linked first, before the account is looked up', async () => {
    rpc.mockResolvedValue({ data: OK, error: null });
    upsert.mockResolvedValue({ error: null });
    found = { staff: { id: 's1' } };
    await googleSignIn();
    await waitFor(() => expect(path).toBe('/'));
    expect(order[0]).toBe('rpc:link_legacy_identity');
    expect(order.indexOf('rpc:link_legacy_identity')).toBeLessThan(order.findIndex((x) => x.startsWith('read:')));
  });

  it('«the email exists» (23505) on the users row: linked, written again, and on in', async () => {
    rpc.mockResolvedValue({ data: { ...OK, staff: 0, users_row: 'existed' }, error: null });
    upsert.mockResolvedValueOnce({ error: { code: '23505', message: 'duplicate key value violates unique constraint "users_email_key"' } }).mockResolvedValueOnce({ error: null });
    found = { staff: { id: 's1' } };
    await googleSignIn();
    await waitFor(() => expect(path).toBe('/'));
    expect(upsert).toHaveBeenCalledTimes(2);
    expect(order.filter((x) => x === 'rpc:link_legacy_identity')).toHaveLength(2);
  });

  it('still taken after that: the setup error on screen, no sign-up form', async () => {
    rpc.mockResolvedValue({ data: { status: 'email_conflict' }, error: null });
    upsert.mockResolvedValue({ error: { code: '23505', message: 'duplicate key' } });
    await googleSignIn();
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('SRV-02');
    expect(path).not.toContain('view=register');
  });

  it('an old platform admin with nothing else: the contact screen, never the sign-up form', async () => {
    rpc.mockResolvedValue({ data: { ...OK, staff: 0, users_row: 'existed', legacy_admin: true }, error: null });
    upsert.mockResolvedValue({ error: null });
    await googleSignIn();
    await waitFor(() => expect((window as any).refreshAuthData).toHaveBeenCalled());
    expect(path).not.toContain('view=register');
    expect(screen.queryByText(ar.login.google_verified)).toBeNull();
    expect(localStorage.getItem('is_registering')).toBeNull();
  });
});

describe('signing in with the email and password', () => {
  it('the old rows are linked right after', async () => {
    signInWithPassword.mockResolvedValue({ error: null });
    rpc.mockResolvedValue({ data: OK, error: null });
    open();
    fireEvent.change(screen.getByPlaceholderText(ar.login.email_or_phone_placeholder), { target: { value: 'old.cashier@shop.test' } });
    fireEvent.change(screen.getByPlaceholderText('••••••••'), { target: { value: 'Secret123' } });
    fireEvent.submit(screen.getByPlaceholderText('••••••••').closest('form')!);
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('link_legacy_identity'));
  });

  it('linking failed: signing in goes on, no error on screen', async () => {
    signInWithPassword.mockResolvedValue({ error: null });
    rpc.mockResolvedValue({ data: null, error: { message: 'down' } });
    open();
    fireEvent.change(screen.getByPlaceholderText(ar.login.email_or_phone_placeholder), { target: { value: 'old.cashier@shop.test' } });
    fireEvent.change(screen.getByPlaceholderText('••••••••'), { target: { value: 'Secret123' } });
    fireEvent.submit(screen.getByPlaceholderText('••••••••').closest('form')!);
    await waitFor(() => expect(rpc).toHaveBeenCalled());
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
