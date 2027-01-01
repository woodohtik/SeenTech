// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import ar from '../../i18n/locales/ar.json';
import AccountIssueScreen, { accountIssueVariant } from './AccountIssueScreen';

// seen-legacy-account-relink-task.md, phase 3: an old platform admin, and an approved shop whose
// setup is done but which was not found, see «تواصل مع إدارة سين» -- not sign-up, not setup.
beforeAll(async () => {
  await i18n.use(initReactI18next).init({ lng: 'ar', resources: { ar: { translation: ar } }, interpolation: { escapeValue: false } });
});
afterEach(cleanup);

const show = (variant: Parameters<typeof AccountIssueScreen>[0]['variant']) =>
  render(<AccountIssueScreen variant={variant} email="old@shop.test" onRetry={vi.fn()} onLogout={vi.fn()} />);

describe('AccountIssueScreen', () => {
  it('an old platform admin: «حسابك القديم يحتاج ربط. تواصل مع إدارة سين.»', () => {
    show('legacy_admin');
    expect(screen.getByText('حسابك القديم يحتاج ربط. تواصل مع إدارة سين.')).toBeTruthy();
    expect(screen.getByRole('heading').textContent).toBe(ar.login.legacy_admin_title);
  });
  it('setup done, no shop: «إعداد محلك مكتمل بس ما لقينا المحل. تواصل مع إدارة سين.»', () => {
    show('setup_done_no_shop');
    expect(screen.getByText('إعداد محلك مكتمل بس ما لقينا المحل. تواصل مع إدارة سين.')).toBeTruthy();
  });
  it('the variants as before, and the two new ones from AuthContext', () => {
    expect(accountIssueVariant({ resolveError: 'x', hasNoProfile: true, accountIssue: 'legacy_admin' })).toBe('error');
    expect(accountIssueVariant({ resolveError: null, hasNoProfile: false, accountIssue: 'legacy_admin' })).toBe('legacy_admin');
    expect(accountIssueVariant({ resolveError: null, hasNoProfile: false, accountIssue: 'setup_done_no_shop' })).toBe('setup_done_no_shop');
    expect(accountIssueVariant({ resolveError: null, hasNoProfile: true })).toBe('no_profile');
    expect(accountIssueVariant({ resolveError: null, hasNoProfile: false, accountIssue: null })).toBe('not_approved');
  });
});

// seen-state-screens-task.md: the five states in the scene, with their own words, a retry and a way out.
it.each([['no_profile', 'account'], ['not_approved', 'account'], ['legacy_admin', 'account'], ['setup_done_no_shop', 'account'], ['error', 'offline']] as const)('%s: the %s scene', (variant, scene) => {
  const onRetry = vi.fn();
  const onLogout = vi.fn();
  render(<AccountIssueScreen variant={variant} email="old@shop.test" detail="code 7" onRetry={onRetry} onLogout={onLogout} />);
  expect(document.querySelector('[data-state-scene]')!.getAttribute('data-state-scene')).toBe(scene);
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  expect(screen.getByText('code 7')).toBeTruthy();
  expect(screen.getByText('old@shop.test')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: ar.common.retry }));
  expect(onRetry).toHaveBeenCalledTimes(1);
  for (const b of screen.getAllByRole('button', { name: ar.common.logout_from_account })) fireEvent.click(b);
  expect(onLogout).toHaveBeenCalledTimes(2);
});
