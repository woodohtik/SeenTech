// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

// seen-trust-compliance-task.md, phase 2 item 4; seen-legal-final-decisions-2026-12-07.md, phase 1.
const state = vi.hoisted(() => ({
  uid: 'owner-1',
  tenant: { owner_uid: 'owner-1', name: 'محل الاختبار' } as Record<string, unknown> | null,
  userRow: { terms_version: '2026-11-23-draft', privacy_version: '2026-12-07-draft-2' } as Record<string, unknown> | null,
  rpc: vi.fn(async () => ({ error: null as unknown })),
  logout: vi.fn(async () => {}),
  exportData: vi.fn(async () => {}),
  acting: null as { token: string; staffId: string } | null,
  staffRow: null as Record<string, unknown> | null,
}));
vi.mock('../lib/actingSession', () => ({ getActingSession: () => state.acting }));
vi.mock('../lib/supabase/client', () => ({
  supabase: {
    from: (table: string) => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: table === 'tenants' ? state.tenant : table === 'staff' ? state.staffRow : state.userRow, error: null }) }) }) }),
    rpc: state.rpc,
  },
}));
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: state.uid }, logout: state.logout }) }));
vi.mock('../services/tenantExportService', () => ({ exportTenantData: state.exportData }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ i18n: { language: 'ar' } }) }));

import LegalReacceptGate, { needsReaccept } from './LegalReacceptGate';
import { PRIVACY_VERSION, TERMS_VERSION } from '../legal/legalVersions';

afterEach(() => {
  cleanup();
  state.uid = 'owner-1';
  state.tenant = { owner_uid: 'owner-1', name: 'محل الاختبار' };
  state.userRow = { terms_version: '2026-11-23-draft', privacy_version: '2026-12-07-draft-2' };
  state.acting = null; state.staffRow = null;
  state.rpc.mockClear(); state.logout.mockClear(); state.exportData.mockClear();
});

// A shared device: the account is the owner's, the person is whoever unlocked it by PIN.
describe('on the owner\u2019s device, unlocked by PIN', () => {
  it('an employee is not asked: the agreement is the owner\u2019s', async () => {
    state.acting = { token: 'x', staffId: 's-cashier' };
    state.staffRow = { uid: 'cashier-9' };
    render(<LegalReacceptGate tenantId="t1" staffId="s-cashier" />);
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('the owner under their own PIN is asked', async () => {
    state.acting = { token: 'x', staffId: 's-owner' };
    state.staffRow = { uid: 'owner-1' };
    render(<LegalReacceptGate tenantId="t1" staffId="s-owner" />);
    expect(await screen.findByRole('dialog', { name: 'حدّثنا الشروط وسياسة الخصوصية' })).toBeTruthy();
  });
});

describe('agreeing again when the texts change', () => {
  it('is needed for an older version, a draft, or none; not for today\'s', () => {
    expect(needsReaccept(null)).toBe(true);
    expect(needsReaccept({ terms_version: null, privacy_version: null })).toBe(true);
    expect(needsReaccept({ terms_version: '2026-11-23-draft', privacy_version: PRIVACY_VERSION })).toBe(true);
    expect(needsReaccept({ terms_version: TERMS_VERSION, privacy_version: '2026-12-07-draft-2' })).toBe(true);
    expect(needsReaccept({ terms_version: TERMS_VERSION, privacy_version: PRIVACY_VERSION })).toBe(false);
  });

  it('the owner who agreed to the draft sees the window, with what changed and the three texts', async () => {
    render(<LegalReacceptGate tenantId="t1" />);
    const dialog = await screen.findByRole('dialog', { name: 'حدّثنا الشروط وسياسة الخصوصية' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.querySelectorAll('li').length).toBeGreaterThan(2);
    const links = screen.getAllByRole('link');
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/terms', '/privacy', '/refund']);
    for (const a of links) expect(a.getAttribute('target')).toBe('_blank');
  });

  it('«أوافق» records today\'s versions with the sign-up\'s own function, and the window goes', async () => {
    render(<LegalReacceptGate tenantId="t1" />);
    fireEvent.click(await screen.findByRole('button', { name: 'أوافق' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(state.rpc).toHaveBeenCalledWith('accept_legal_terms', { p_terms_version: TERMS_VERSION, p_privacy_version: PRIVACY_VERSION });
  });

  it('a failed recording keeps the window and says so', async () => {
    state.rpc.mockResolvedValueOnce({ error: { message: 'x' } });
    render(<LegalReacceptGate tenantId="t1" />);
    fireEvent.click(await screen.findByRole('button', { name: 'أوافق' }));
    expect((await screen.findByRole('alert')).textContent).toContain('تعذّر تسجيل موافقتك');
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('without agreeing the owner can still sign out and export the shop\'s data', async () => {
    render(<LegalReacceptGate tenantId="t1" />);
    fireEvent.click(await screen.findByRole('button', { name: 'تصدير بياناتي' }));
    expect(state.exportData).toHaveBeenCalledWith('t1', 'محل الاختبار');
    fireEvent.click(screen.getByRole('button', { name: 'تسجيل الخروج' }));
    expect(state.logout).toHaveBeenCalled();
    expect(state.rpc).not.toHaveBeenCalled();
  });

  it('the owner who agreed to today\'s versions is not asked', async () => {
    state.userRow = { terms_version: TERMS_VERSION, privacy_version: PRIVACY_VERSION };
    render(<LegalReacceptGate tenantId="t1" />);
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('staff, and support looking into the shop, are not asked: the agreement is the owner\'s', async () => {
    state.uid = 'cashier-9';
    render(<LegalReacceptGate tenantId="t1" />);
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
