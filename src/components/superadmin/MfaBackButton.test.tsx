// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const lang = { current: 'ar' };
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: lang.current } }) }));
const signOut = vi.fn();
vi.mock('../../lib/supabase/client', () => ({ supabase: { auth: { signOut: (...a: unknown[]) => signOut(...a) } } }));
const endActingSession = vi.fn(async () => {});
vi.mock('../../lib/actingSession', () => ({ endActingSession: () => endActingSession() }));

import { MfaBackButton } from './MfaBackButton';

const replace = vi.fn();
beforeEach(() => {
  signOut.mockReset();
  endActingSession.mockClear();
  replace.mockReset();
  lang.current = 'ar';
  Object.defineProperty(window, 'location', { configurable: true, value: { ...window.location, replace } });
});
afterEach(cleanup);

describe('«رجوع» on the two-step pages (seen-admin-mfa-back-task.md)', () => {
  it('a 44px button named «رجوع لتسجيل الدخول», that does not submit the code\'s form', () => {
    render(<MfaBackButton />);
    const button = screen.getByRole('button', { name: 'saas.mfa_back_label' });
    expect(button.getAttribute('type')).toBe('button');
    expect(button.className).toContain('min-h-11');
    expect(button.textContent).toContain('saas.mfa_back');
  });

  it('ends the PIN session, signs out on this device only, then replaces the page with /login', async () => {
    const order: string[] = [];
    endActingSession.mockImplementation(async () => { order.push('acting'); });
    signOut.mockImplementation(async () => { order.push('signOut'); return { error: null }; });
    replace.mockImplementation(() => order.push('replace'));
    render(<MfaBackButton />);
    fireEvent.click(screen.getByRole('button', { name: 'saas.mfa_back_label' }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/login'));
    expect(signOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(order).toEqual(['acting', 'signOut', 'replace']);
  });

  it('a sign-out that fails stays here: a clear message, and the button works again', async () => {
    signOut.mockResolvedValueOnce({ error: new Error('Failed to fetch') });
    render(<MfaBackButton />);
    const button = screen.getByRole('button', { name: 'saas.mfa_back_label' });
    fireEvent.click(button);
    expect(await screen.findByRole('alert')).toHaveTextContent('saas.mfa_back_failed');
    expect(replace).not.toHaveBeenCalled();
    expect(button).not.toBeDisabled();
    signOut.mockResolvedValueOnce({ error: null });
    fireEvent.click(button);
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/login'));
  });

  it('a sign-out that throws is the same failure', async () => {
    signOut.mockRejectedValueOnce(new Error('offline'));
    render(<MfaBackButton />);
    fireEvent.click(screen.getByRole('button', { name: 'saas.mfa_back_label' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('saas.mfa_back_failed');
    expect(replace).not.toHaveBeenCalled();
  });

  it('pressed twice while it works: once', async () => {
    let finish!: (v: { error: null }) => void;
    signOut.mockImplementation(() => new Promise((r) => { finish = r; }));
    render(<MfaBackButton />);
    const button = screen.getByRole('button', { name: 'saas.mfa_back_label' });
    fireEvent.click(button);
    await waitFor(() => expect(button).toBeDisabled());
    expect(button.getAttribute('aria-busy')).toBe('true');
    fireEvent.click(button);
    finish({ error: null });
    await waitFor(() => expect(replace).toHaveBeenCalledTimes(1));
    expect(signOut).toHaveBeenCalledTimes(1);
  });

  it('disabled while the code is being checked', () => {
    render(<MfaBackButton disabled />);
    expect(screen.getByRole('button', { name: 'saas.mfa_back_label' })).toBeDisabled();
  });

  it('its arrow points right in Arabic and Urdu, left in English', () => {
    const arrow = () => document.querySelector('[data-mfa-back-arrow]')!.getAttribute('data-mfa-back-arrow');
    render(<MfaBackButton />);
    expect(arrow()).toBe('right');
    cleanup();
    lang.current = 'ur';
    render(<MfaBackButton />);
    expect(arrow()).toBe('right');
    cleanup();
    lang.current = 'en';
    render(<MfaBackButton />);
    expect(arrow()).toBe('left');
  });
});
