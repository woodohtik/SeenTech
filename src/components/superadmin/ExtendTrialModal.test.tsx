// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const rpc = vi.fn();
vi.mock('../ui/Modal', () => ({
  Modal: ({ isOpen, title, children, footer }: { isOpen: boolean; title: React.ReactNode; children: React.ReactNode; footer: React.ReactNode }) =>
    isOpen ? <div role="dialog"><h2>{title}</h2>{children}{footer}</div> : null,
}));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${JSON.stringify(o)}` : k), i18n: { language: 'ar', dir: () => 'rtl' } }),
}));
vi.mock('../../lib/supabase/client', () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...a) } }));

import ExtendTrialModal from './ExtendTrialModal';

afterEach(() => {
  cleanup();
  rpc.mockReset();
});

const open = (onDone = vi.fn()) => {
  render(<ExtendTrialModal isOpen tenant={{ id: 't1', name: 'محل' }} onClose={() => {}} onDone={onDone} />);
  return onDone;
};
const days = () => screen.getByLabelText(/extend\.days/) as HTMLInputElement;
const submit = () => fireEvent.click(screen.getByRole('button', { name: 'saas.console.extend.submit' }));

// seen-superadmin-audit-2026-12-10-task.md, phase 1 item 8.
describe('ExtendTrialModal', () => {
  it('14 days by default', () => {
    open();
    expect(days().value).toBe('14');
  });

  it('needs a reason, and days from 1 to 90', async () => {
    open();
    submit();
    expect(await screen.findByText('saas.console.extend.reason_required')).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/extend\.reason/), { target: { value: 'طلب المالك' } });
    for (const bad of ['0', '91', '']) {
      fireEvent.change(days(), { target: { value: bad } });
      submit();
      expect(await screen.findByText(/saas.console.extend.days_invalid/)).toBeTruthy();
    }
    expect(rpc).not.toHaveBeenCalled();
  });

  it('calls admin_extend_trial with the days and the reason', async () => {
    rpc.mockResolvedValue({ data: { trial_ends_at: '2026-12-31T00:00:00Z' }, error: null });
    const onDone = open();
    fireEvent.change(days(), { target: { value: '21' } });
    fireEvent.change(screen.getByLabelText(/extend\.reason/), { target: { value: ' طلب المالك ' } });
    submit();
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('admin_extend_trial', { p_tenant_id: 't1', p_days: 21, p_reason: 'طلب المالك' }));
    await waitFor(() => expect(onDone).toHaveBeenCalledWith({ trialEndsAt: '2026-12-31T00:00:00Z' }));
  });

  // seen-order-speed-number-fields-task.md, phase 3 (batch 5): a NumberField.
  it('the days are a text field; ٢١ is 21', async () => {
    rpc.mockResolvedValue({ data: { trial_ends_at: '2026-12-31T00:00:00Z' }, error: null });
    open();
    expect(days().type).toBe('text');
    fireEvent.focus(days());
    fireEvent.change(days(), { target: { value: '٢١' } });
    expect(days().value).toBe('21');
    fireEvent.change(screen.getByLabelText(/extend\.reason/), { target: { value: 'طلب المالك' } });
    submit();
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('admin_extend_trial', { p_tenant_id: 't1', p_days: 21, p_reason: 'طلب المالك' }));
  });
});
