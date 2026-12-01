// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';

const retry = vi.fn(async (..._a: unknown[]) => 'none');
vi.mock('../lib/referralSignup', () => ({ retryPendingReferralOnce: (...a: unknown[]) => retry(...a) }));
let auth: Record<string, unknown> = {};
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => auth }));

import { useReferralRetry } from './useReferralRetry';

// seen-referral-program-fix-unify-task.md, phase 1 item 4: a kept code that
// failed at sign-up is tried again at the owner's sign-in.
afterEach(() => { cleanup(); retry.mockClear(); });
function Probe() { useReferralRetry(); return null; }

it('an owner with a shop: tried with the shop', () => {
  auth = { user: { id: 'u1' }, userRole: 'owner', tenantId: 't1' };
  render(<Probe />);
  expect(retry).toHaveBeenCalledWith('t1');
});

it('staff, the platform, or no shop yet: not tried', () => {
  for (const a of [{ user: { id: 'u1' }, userRole: 'cashier', tenantId: 't1' }, { user: { id: 'u1' }, userRole: 'owner', tenantId: 'saas' }, { user: { id: 'u1' }, userRole: 'owner', tenantId: null }, { user: null, userRole: 'owner', tenantId: 't1' }]) {
    auth = a; render(<Probe />); cleanup();
  }
  expect(retry).not.toHaveBeenCalled();
});
