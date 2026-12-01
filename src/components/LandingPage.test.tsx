// @vitest-environment jsdom
import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render } from '@testing-library/react';
import LandingPage from './LandingPage';

// Visitors here are never authenticated (App.tsx only renders this component
// in the unauthenticated branch of its root route), so there is no
// in-progress sale to protect -- unlike the rest of the app, it's safe to
// auto-apply a pending update instead of waiting for a banner click.
let updateListener: (() => void) | null = null;
const mocks = vi.hoisted(() => ({
  isUpdateAvailable: vi.fn(() => false),
  applyPendingUpdate: vi.fn(),
}));

vi.mock('../lib/pwaUpdate', () => ({
  isUpdateAvailable: mocks.isUpdateAvailable,
  applyPendingUpdate: mocks.applyPendingUpdate,
  onUpdateAvailable: (listener: () => void) => {
    updateListener = listener;
    return () => { updateListener = null; };
  },
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => vi.fn(),
}));

beforeEach(() => {
  mocks.isUpdateAvailable.mockReturnValue(false);
  mocks.applyPendingUpdate.mockClear();
  updateListener = null;
});

describe('LandingPage auto-update', () => {
  test('applies a pending update immediately if one is already available on mount', () => {
    mocks.isUpdateAvailable.mockReturnValue(true);
    render(<LandingPage />);
    expect(mocks.applyPendingUpdate).toHaveBeenCalledTimes(1);
  });

  test('applies the update as soon as one becomes available while mounted', () => {
    render(<LandingPage />);
    expect(mocks.applyPendingUpdate).not.toHaveBeenCalled();
    updateListener?.();
    expect(mocks.applyPendingUpdate).toHaveBeenCalledTimes(1);
  });

  test('never applies anything when no update is available', () => {
    render(<LandingPage />);
    expect(mocks.applyPendingUpdate).not.toHaveBeenCalled();
  });
});

// seen-referral-program-fix-unify-task.md, phase 1: the landing page's
// buttons (target="_parent") are real page loads that now carry ?ref=, and
// nothing leaves the site.
describe('resolveLandingNavigation', () => {
  const O = 'https://seentech.io';
  test('a register button carries the kept code, as a real page load', async () => {
    const { resolveLandingNavigation } = await import('./LandingPage');
    expect(resolveLandingNavigation('/login?view=register', true, O, 'S4D5F40')).toEqual({ kind: 'page', path: '/login?view=register&ref=S4D5F40' });
  });
  test('an in-app link goes through the router; another page is left alone', async () => {
    const { resolveLandingNavigation } = await import('./LandingPage');
    expect(resolveLandingNavigation('/pricing', false, O, 'S4D5F40')).toEqual({ kind: 'router', path: '/pricing' });
    expect(resolveLandingNavigation('/blog/x#top', true, O, 'S4D5F40')).toEqual({ kind: 'page', path: '/blog/x#top' });
  });
  test('a code already on the link is kept as it is', async () => {
    const { resolveLandingNavigation } = await import('./LandingPage');
    expect(resolveLandingNavigation('/login?view=register&ref=P13672C', true, O, 'S4D5F40').path).toBe('/login?view=register&ref=P13672C');
  });
  test('nothing that resolves to another site', async () => {
    const { resolveLandingNavigation } = await import('./LandingPage');
    for (const p of ['//evil.example/x', '/\\evil.example', 'https://evil.example/']) {
      expect(resolveLandingNavigation(p, true, O, null)).toEqual({ kind: 'none', path: '' });
    }
  });
});
