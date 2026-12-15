// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

// seen-split-payment-task.md, phase 2 (d): the customer's statement takes the rest part cash, part network,
// in one step (record_order_payment_split), as «استكمال الدفع» does.
const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('../../lib/supabase/client', () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...a) } }));
const t = (k: string, o?: Record<string, unknown>) =>
  k === 'orders.split.confirm' ? `تأكيد: نقدي ${o?.cash} + شبكة ${o?.network}`
  : k === 'orders.split.part_note' ? `${o?.note} (${o?.method} ${o?.amount})` : k;
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t, i18n: { language: 'ar' } }) }));
vi.mock('../../hooks/useVerticalTerms', () => ({ useVerticalTerms: () => (k: string) => k }));
vi.mock('../../contexts/StaffContext', () => ({ useStaff: () => ({ currentStaff: { id: 'ST1', name: 'كاشير' } }) }));
vi.mock('../../contexts/ToastContext', () => ({ useToast: () => ({ error: vi.fn(), success: vi.fn() }) }));
vi.mock('../../services/employeeAuditService', () => ({ logEmployeeAction: vi.fn(async () => {}) }));
vi.mock('../../utils/shiftHelper', () => ({ getOpenShiftId: async () => 'S1' }));
vi.mock('../shift/useShiftGate', () => ({ useShiftGate: () => ({ ensure: async () => 'open' }) }));
vi.mock('../PriceDisplay', () => ({ PriceDisplay: ({ amount }: { amount: number }) => <span>{amount}</span> }));
vi.mock('../DateTimeDisplay', () => ({ default: () => null }));

import CustomerStatementModal from './CustomerStatementModal';

afterEach(cleanup);
beforeEach(() => {
  rpc.mockReset();
  rpc.mockResolvedValue({ data: { paid_amount: 575, remaining_amount: 0, completed: false }, error: null });
});

const ORDER = { id: 'O1', orderNumber: '77', totalAmount: 575, paidAmount: 200, remainingAmount: 375, status: 'ready', items: [], createdAt: '2026-12-15T08:00:00Z', orderDate: '2026-12-15T08:00:00Z' } as any;
const CUSTOMER = { id: 'C1', name: 'عميل', phone: '0500000000' } as any;

describe('the customer\'s statement: the rest in two parts', () => {
  it('375 left: 75 cash and 300 network in one call', async () => {
    const onRefresh = vi.fn();
    render(<CustomerStatementModal customer={CUSTOMER} orders={[ORDER]} onClose={() => {}} onRefresh={onRefresh} tenantId="T1" />);
    fireEvent.click(screen.getAllByRole('button', { name: 'saas.details' })[0]);
    fireEvent.click(screen.getAllByRole('button', { name: 'orders.pay_remaining' })[0]);
    fireEvent.click(screen.getAllByRole('button', { name: 'common.payment_methods.split' })[0]);
    fireEvent.change(screen.getAllByLabelText('common.payment_methods.cash')[0], { target: { value: '75' } });
    expect((screen.getAllByLabelText('common.payment_methods.network')[0] as HTMLInputElement).value).toBe('300');
    fireEvent.click(screen.getAllByRole('button', { name: 'تأكيد: نقدي 75.00 + شبكة 300.00' })[0]);
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('record_order_payment_split', expect.objectContaining({
      p_order_id: 'O1', p_shift_id: 'S1', p_parts: [expect.objectContaining({ method: 'cash', amount: 75 }), expect.objectContaining({ method: 'network', amount: 300 })],
    })));
    expect(rpc.mock.calls.some((c) => c[0] === 'record_order_payment')).toBe(false);
    await waitFor(() => expect(onRefresh).toHaveBeenCalled());
  });

  it('what the rest is paid with: the same four as «استكمال الدفع»', () => {
    render(<CustomerStatementModal customer={CUSTOMER} orders={[ORDER]} onClose={() => {}} onRefresh={() => {}} tenantId="T1" />);
    fireEvent.click(screen.getAllByRole('button', { name: 'saas.details' })[0]);
    fireEvent.click(screen.getAllByRole('button', { name: 'orders.pay_remaining' })[0]);
    for (const way of ['cash', 'network', 'bank_transfer', 'split']) {
      expect(screen.getAllByRole('button', { name: `common.payment_methods.${way}` }).length).toBeGreaterThan(0);
    }
  });
});
