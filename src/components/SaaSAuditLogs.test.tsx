// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }),
}));
vi.mock('../contexts/ToastContext', () => ({ useToast: () => ({ handleError: vi.fn() }) }));
vi.mock('./ui/Modal', () => ({
  Modal: ({ isOpen, title, children }: { isOpen: boolean; title: string; children: React.ReactNode }) =>
    isOpen ? <div role="dialog" aria-label={title}>{children}</div> : null,
}));

const rows: Record<string, unknown[]> = {
  saas_security_logs: [
    { id: 1, action: 'tax_invoice_tamper_bypass', details: 'DELETE on tax_invoices for shop X', user_email: 'boss@seen.test', occurred_at: '2026-12-10T10:00:00Z' },
    { id: 2, action: 'activate_plan', details: 'plan pro, 999', user_email: 'boss@seen.test', occurred_at: '2026-12-11T09:00:00Z' },
  ],
  audit_logs: [
    { id: 7, action: 'trash tenant', details: 'old line', performed_by_email: 'old@seen.test', occurred_at: '2026-12-01T09:00:00Z', type: 'deletion' },
  ],
};
vi.mock('../lib/supabase/client', () => {
  const chain = (table: string) => {
    const q = { select: () => q, order: () => q, limit: () => Promise.resolve({ data: rows[table], error: null }) };
    return q;
  };
  const channel = { on: () => channel, subscribe: () => channel };
  return { supabase: { from: chain, channel: () => channel, removeChannel: vi.fn() } };
});

import SaaSAuditLogs from './SaaSAuditLogs';
afterEach(cleanup);

describe('«سجل التدقيق»: one list, newest first, every action named', () => {
  it('the security log and the old lines together, each action from the dictionary', async () => {
    render(<SaaSAuditLogs />);
    await screen.findByText('saas.console.log_actions.activate_plan');
    const names = [...document.querySelectorAll('[data-log-action]')].map((e) => e.textContent);
    expect(names).toEqual([
      'saas.console.log_actions.activate_plan',
      'saas.console.log_actions.tax_invoice_tamper_bypass',
      'saas.console.log_actions.trash_tenant',
    ]);
    // A tamper line that deleted is a deletion; the old bin line too.
    expect(screen.getAllByText('saas.console.log_kind.deletion')).toHaveLength(2);
  });

  it('the details open in a window', async () => {
    render(<SaaSAuditLogs />);
    const details = await screen.findByText('plan pro, 999');
    fireEvent.click(details.closest('button')!);
    expect(screen.getByRole('dialog', { name: 'saas.console.log_actions.activate_plan' }).textContent).toContain('plan pro, 999');
  });
});
