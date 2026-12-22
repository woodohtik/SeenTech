// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import ar from '../i18n/locales/ar.json';

// seen-auth-page-polish-task.md: the page was always 150-250px taller than the screen -- the blue panel ended
// halfway down and a grey band with the policy links (and 96px kept for the cookie notice) showed under it.
const signInWithPassword = vi.fn();
const from = vi.fn();
vi.mock('../lib/supabase/client', () => ({
  supabase: { auth: { signInWithPassword: (...a: unknown[]) => signInWithPassword(...a), signOut: vi.fn() }, from: (...a: unknown[]) => from(...a), rpc: vi.fn() },
}));
vi.mock('../lib/logger', () => ({ logError: vi.fn() }));
vi.mock('./BuildStamp', () => ({ default: () => null }));
vi.mock('./Branding', () => ({ default: () => null }));
vi.mock('./LoginHeroDecor', () => ({ default: () => null }));
vi.mock('./public/BusinessFooter', () => ({ default: () => <nav data-testid="legal-links" /> }));
vi.mock('../services/referralService', () => ({ recordReferralOnSignup: vi.fn() }));
vi.mock('../services/partnerReferralService', () => ({ recordReferralOnPartnerSignup: vi.fn() }));
// seen-trial-skip-setup-task.md: the activity pills read the activity list (a read, not a send).
vi.mock('../services/verticalService', () => ({ DEFAULT_VERTICAL: 'mens_tailoring', listVerticals: async () => [{ key: 'mens_tailoring', name_ar: 'خياطة رجالية', readiness: 'ready' }] }));

import LoginPage from './auth/LoginPage';

beforeAll(async () => {
  await i18n.use(initReactI18next).init({ lng: 'ar', resources: { ar: { translation: ar } }, interpolation: { escapeValue: false } });
});
beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); signInWithPassword.mockReset(); from.mockReset(); });

const page = (url = '/login') => render(<MemoryRouter initialEntries={[url]}><LoginPage /></MemoryRouter>);
const q = (sel: string) => document.querySelector(sel) as HTMLElement;

describe('the layout', () => {
  it('one screen tall at least; the blue panel stays put, as tall as the screen, while the form\'s column scrolls', () => {
    page();
    const root = q('[data-auth-page]');
    expect(root.className).toContain('min-h-dvh');
    expect(root.className).toContain('lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]');
    const hero = q('[data-auth-hero]');
    expect(hero.className).toContain('lg:sticky');
    expect(hero.className).toContain('lg:top-0');
    expect(hero.className).toContain('lg:h-dvh');
    // min-w-0: without it the column grows to its content and the phone scrolls sideways (410px on 390).
    expect(q('[data-auth-column]').className).toContain('min-w-0');
  });

  it('the policy links are the last thing in the form\'s column, not a grey band of their own; no 96px kept below', () => {
    page();
    const column = q('[data-auth-column]');
    const links = screen.getByTestId('legal-links');
    expect(column.contains(links)).toBe(true);
    expect(links.closest('footer')!.className).toContain('mt-auto');
    expect(document.querySelector('.pb-24')).toBeNull();
    expect(column.className).toContain('var(--seen-consent-h,0px)');
  });

  it('on a phone the home and language bar sticks to the top, and takes a background once the page has scrolled', () => {
    page();
    const bar = q('[data-auth-bar]');
    expect(bar.className).toContain('sticky');
    expect(bar.className).toContain('top-0');
    expect(bar.className).toContain('lg:absolute');
    expect(bar.getAttribute('data-scrolled')).toBe('false');
    act(() => { Object.defineProperty(window, 'scrollY', { value: 20, configurable: true }); window.dispatchEvent(new Event('scroll')); });
    expect(bar.getAttribute('data-scrolled')).toBe('true');
    act(() => { Object.defineProperty(window, 'scrollY', { value: 0, configurable: true }); window.dispatchEvent(new Event('scroll')); });
    expect(bar.getAttribute('data-scrolled')).toBe('false');
  });

  it('the fields and the main button are 48px: the button no longer 56', () => {
    page();
    const button = screen.getByRole('button', { name: ar.login.login_button });
    expect(button.className).toContain('h-12');
    expect(button.className).not.toContain('h-14');
    expect(screen.getByPlaceholderText(ar.login.email_or_phone_placeholder).parentElement!.className).toContain('h-12');
  });
});

describe('the fields', () => {
  const field = (label: RegExp) => screen.getByLabelText(label) as HTMLInputElement;

  it('sign-up with nothing typed: every field says why, the first one has the focus, and nothing is sent', () => {
    page('/login?view=register');
    fireEvent.click(screen.getByRole('button', { name: ar.login.register_button }));
    for (const label of [/^الاسم/, /^رقم الجوال/, /^البريد الإلكتروني/, /^كلمة المرور/]) {
      expect(field(label).getAttribute('aria-invalid'), String(label)).toBe('true');
    }
    expect(document.activeElement).toBe(field(/^الاسم/));
    expect(screen.getByText(ar.login.errors.invalid_phone)).toBeTruthy();
    expect(from).not.toHaveBeenCalled();
  });

  it('a wrong value says why when the field is left, and the tick shows once it is right', () => {
    page('/login?view=register');
    const phone = field(/^رقم الجوال/);
    fireEvent.change(phone, { target: { value: '0512' } });
    // Not while typing.
    expect(phone.getAttribute('aria-invalid')).toBeNull();
    fireEvent.blur(phone);
    expect(phone.getAttribute('aria-invalid')).toBe('true');
    fireEvent.change(phone, { target: { value: '0551234567' } });
    expect(phone.getAttribute('aria-invalid')).toBeNull();
    expect(phone.parentElement!.querySelector('[data-valid-mark]')!.getAttribute('data-on')).toBe('true');
  });

  it('one word of a name gets no tick and stops nothing; two words get the tick', () => {
    page('/login?view=register');
    const name = field(/^الاسم/);
    fireEvent.change(name, { target: { value: 'محمد' } });
    fireEvent.blur(name);
    expect(name.getAttribute('aria-invalid')).toBeNull();
    expect(name.parentElement!.querySelector('[data-valid-mark]')!.getAttribute('data-on')).toBe('false');
    fireEvent.change(name, { target: { value: 'محمد العتيبي' } });
    expect(name.parentElement!.querySelector('[data-valid-mark]')!.getAttribute('data-on')).toBe('true');
  });

  it('everything right but the agreement: the agreement shakes and says why', () => {
    page('/login?view=register');
    fireEvent.change(field(/^الاسم/), { target: { value: 'محمد العتيبي' } });
    fireEvent.change(field(/^رقم الجوال/), { target: { value: '0551234567' } });
    fireEvent.change(field(/^البريد الإلكتروني/), { target: { value: 'owner@shop.test' } });
    fireEvent.change(field(/^كلمة المرور/), { target: { value: 'Seen2026x' } });
    fireEvent.click(screen.getByRole('button', { name: ar.login.register_button }));
    expect(screen.getByRole('checkbox').closest('label')!.className).toContain('seen-shake');
    expect(screen.getByRole('alert').textContent).toContain(ar.login.errors.accept_terms_required);
    expect(from).not.toHaveBeenCalled();
  });

  it('sign-in with neither an email nor a phone: it says why and sends nothing', () => {
    page();
    fireEvent.change(screen.getByPlaceholderText(ar.login.email_or_phone_placeholder), { target: { value: 'owner' } });
    fireEvent.change(screen.getByPlaceholderText('••••••••'), { target: { value: 'Secret123' } });
    fireEvent.click(screen.getByRole('button', { name: ar.login.login_button }));
    expect(screen.getByPlaceholderText(ar.login.email_or_phone_placeholder).getAttribute('aria-invalid')).toBe('true');
    expect(signInWithPassword).not.toHaveBeenCalled();
  });

  it('pressing the button keeps the focus in the field: its error no longer moves the button from under the pointer', () => {
    page('/login?view=register');
    // fireEvent returns false when the press's default (moving the focus) was stopped.
    expect(fireEvent.mouseDown(screen.getByRole('button', { name: ar.login.register_button }))).toBe(false);
    cleanup();
    page();
    expect(fireEvent.mouseDown(screen.getByRole('button', { name: ar.login.login_button }))).toBe(false);
  });

  it('while signing in the button says so, in the same place', async () => {
    signInWithPassword.mockReturnValue(new Promise(() => {}));
    page();
    fireEvent.change(screen.getByPlaceholderText(ar.login.email_or_phone_placeholder), { target: { value: 'owner@shop.test' } });
    fireEvent.change(screen.getByPlaceholderText('••••••••'), { target: { value: 'Secret123' } });
    fireEvent.click(screen.getByRole('button', { name: ar.login.login_button }));
    expect(await screen.findByRole('button', { name: ar.login.signing_in })).toBeTruthy();
    expect(signInWithPassword).toHaveBeenCalledWith({ email: 'owner@shop.test', password: 'Secret123' });
  });
});
