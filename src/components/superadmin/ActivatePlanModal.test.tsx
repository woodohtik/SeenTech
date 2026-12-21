// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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

import ActivatePlanModal from './ActivatePlanModal';
import type { AdminPlan } from './adminData';

const plans: AdminPlan[] = [
  { id: 'free', name: 'المجانية', price: 0, features: [], maxStaff: 2, maxOrders: 0, billingPeriod: 'year', isActive: true },
  { id: 'basic', name: 'الأساسية', price: 999, features: [], maxStaff: 5, maxOrders: 0, billingPeriod: 'year', isActive: true },
  { id: 'old', name: 'قديمة موقوفة', price: 500, features: [], maxStaff: 5, maxOrders: 0, billingPeriod: 'year', isActive: false },
];
const tenant = { id: 't1', name: 'محل الأناقة', planId: 'free' };

beforeEach(() => rpc.mockResolvedValue({ data: { plan_id: 'basic', subscription_end_date: '2027-12-10T00:00:00Z', amount: 999 }, error: null }));
afterEach(() => {
  cleanup();
  rpc.mockReset();
});

const open = (onDone = vi.fn()) => {
  render(<ActivatePlanModal isOpen tenant={tenant} plans={plans} onClose={() => {}} onDone={onDone} />);
  return onDone;
};

// seen-superadmin-audit-2026-12-10-task.md, phase 1 item 6: activating and
// renewing are one window, through admin_activate_plan, with an amount and a reason.
describe('ActivatePlanModal', () => {
  it('offers the active plans only, a paid one first, its price as the amount', () => {
    open();
    expect(screen.queryByText(/قديمة موقوفة/)).toBeNull();
    expect((screen.getByLabelText(/activate\.amount/) as HTMLInputElement).value).toBe('999');
  });

  it('will not activate without a reason', async () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'saas.console.activate.submit' }));
    expect(await screen.findByText('saas.console.activate.reason_required')).toBeTruthy();
    expect(rpc).not.toHaveBeenCalled();
  });

  it('calls admin_activate_plan with the plan, amount, payment method and reason', async () => {
    const onDone = open();
    fireEvent.change(screen.getByLabelText(/activate\.amount/), { target: { value: '800' } });
    fireEvent.change(screen.getByLabelText(/activate\.reason/), { target: { value: '  تحويل بنكي من المحل  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'saas.console.activate.submit' }));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('admin_activate_plan', {
      p_tenant_id: 't1', p_plan_id: 'basic', p_amount: 800, p_reason: 'تحويل بنكي من المحل', p_payment_method: 'bank_transfer',
    }));
    await waitFor(() => expect(onDone).toHaveBeenCalledWith({ planId: 'basic', subscriptionEndDate: '2027-12-10T00:00:00Z' }));
  });

  // seen-order-speed-number-fields-task.md, phase 3 (batch 5): a NumberField -- a minus cannot be typed (-5 is 5),
  // Arabic digits are numbers, and an empty amount is still refused.
  it('no minus (-5 is 5), ٨٠٠ is 800, and an empty amount is refused', async () => {
    open();
    const amount = screen.getByLabelText(/activate\.amount/) as HTMLInputElement;
    expect(amount.type).toBe('text');
    fireEvent.change(amount, { target: { value: '-5' } });
    expect(amount.value).toBe('5');
    fireEvent.change(amount, { target: { value: '٨٠٠' } });
    expect(amount.value).toBe('800');
    fireEvent.change(amount, { target: { value: '' } });
    fireEvent.change(screen.getByLabelText(/activate\.reason/), { target: { value: 'سبب' } });
    fireEvent.click(screen.getByRole('button', { name: 'saas.console.activate.submit' }));
    expect(await screen.findByText('saas.console.activate.amount_invalid')).toBeTruthy();
    expect(rpc).not.toHaveBeenCalled();
  });

  it('shows the server refusal as a friendly line and stays open', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'forbidden', code: '42501' } });
    const onDone = open();
    fireEvent.change(screen.getByLabelText(/activate\.reason/), { target: { value: 'سبب' } });
    fireEvent.click(screen.getByRole('button', { name: 'saas.console.activate.submit' }));
    expect(await screen.findByText('saas.console.activate.failed')).toBeTruthy();
    expect(onDone).not.toHaveBeenCalled();
  });
});
