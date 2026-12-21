// @vitest-environment jsdom
/**
 * seen-live-audit-round4-2026-12-03-task.md:
 * - M4: turning a quote into an order asks for the delivery date and the
 *   payment method (the order was due at the moment of conversion, the
 *   deposit always cash).
 * - M5 (founder question 2, default): a customer who approves in the shop is
 *   recorded by the staff member, without a WhatsApp link.
 */
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.fn(async () => ({ data: { order: {}, deposit_skipped: false }, error: null }));
const updates: Record<string, unknown>[] = [];
const chain: Record<string, unknown> = {};
chain.update = (v: Record<string, unknown>) => { updates.push(v); return chain; };
chain.eq = () => chain; chain.select = () => chain;
chain.single = async () => ({ data: { ...updates[updates.length - 1], id: 'q1' }, error: null });
chain.maybeSingle = async () => ({ data: { starts_at: '2026-12-05T15:00:00Z' }, error: null });
vi.mock('../../lib/supabase/client', () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...(a as [])), from: () => chain } }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));
vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn() }));
vi.mock('../../contexts/ToastContext', () => ({ useToast: () => ({ success: vi.fn(), warning: vi.fn(), handleError: vi.fn() }) }));
vi.mock('../../contexts/StaffContext', () => ({ useStaff: () => ({ currentStaff: { id: 's1', name: 'سالم' } }) }));

import { ApproveInShop, QuoteConvertBox, QuoteVisitBooked } from './QuoteNextSteps';

afterEach(() => { cleanup(); rpc.mockClear(); updates.length = 0; });

const row = { id: 'q1', deposit_percent: 30 } as any;

describe('turning an approved quote into an order', () => {
  it('sends the delivery date and the payment method chosen', async () => {
    render(<QuoteConvertBox row={row} chosenTotal={400} onConverted={() => {}} />);
    fireEvent.change(screen.getByLabelText('quotes.delivery_date'), { target: { value: '2026-12-20' } });
    fireEvent.click(screen.getByRole('button', { name: 'common.payment_methods.bank_transfer' }));
    fireEvent.click(screen.getByRole('button', { name: 'quotes.convert' }));
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(1));
    const args = (rpc.mock.calls[0] as unknown[])[1] as Record<string, unknown>;
    expect(args.p_payment_method).toBe('bank_transfer');
    expect(String(args.p_delivery_date)).toContain('2026-12-20');
    expect(args.p_paid).toBe(120);
  });

  // seen-split-payment-task.md, phase 3: the deposit in parts.
  it('«نقدي + شبكة»: 120 as 50 cash + 70 network, both sent, the larger part\'s way', async () => {
    render(<QuoteConvertBox row={row} chosenTotal={400} onConverted={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'common.payment_methods.split' }));
    const cashField = screen.getByLabelText('common.payment_methods.cash') as HTMLInputElement;
    await waitFor(() => expect(document.activeElement).toBe(cashField));
    fireEvent.change(cashField, { target: { value: '50' } });
    expect((screen.getByLabelText('common.payment_methods.network') as HTMLInputElement).value).toBe('70');
    fireEvent.click(screen.getByRole('button', { name: 'quotes.convert' }));
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(1));
    const args = (rpc.mock.calls[0] as unknown[])[1] as Record<string, unknown>;
    expect(args.p_paid).toBe(120);
    expect(args.p_payment_method).toBe('network');
    expect(args.p_payment_parts).toEqual([{ method: 'cash', amount: 50 }, { method: 'network', amount: 70 }]);
  });
  it('one way sends no parts (the call the database had before)', async () => {
    render(<QuoteConvertBox row={row} chosenTotal={400} onConverted={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'quotes.convert' }));
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(1));
    expect('p_payment_parts' in ((rpc.mock.calls[0] as unknown[])[1] as Record<string, unknown>)).toBe(false);
  });
  it('suggests a delivery date a week ahead, not today', () => {
    render(<QuoteConvertBox row={row} chosenTotal={400} onConverted={() => {}} />);
    const value = (screen.getByLabelText('quotes.delivery_date') as HTMLInputElement).value;
    expect(value > new Date().toISOString().slice(0, 10)).toBe(true);
  });
});

describe('the customer approves in the shop', () => {
  it('records the approval with the staff member\'s name', async () => {
    const onApproved = vi.fn();
    render(<ApproveInShop quoteId="q1" options={[]} onApproved={onApproved} />);
    fireEvent.click(screen.getByRole('button', { name: 'quotes.approve_in_shop' }));
    await waitFor(() => expect(onApproved).toHaveBeenCalled());
    expect(updates[0].status).toBe('approved');
    expect(updates[0].chosen_option).toBeNull();
    expect(String(updates[0].responded_name)).toContain('سالم');
  });
});

// Round 5 M3: the booked visit read «محجوزة» with no date.
describe('the visit booked from the quote', () => {
  it('shows when it is', async () => {
    render(<QuoteVisitBooked appointmentId="a1" />);
    expect(await screen.findByText(/quotes.visit_booked_at/)).toBeTruthy();
  });
});

// seen-order-speed-number-fields-task.md, phase 2 item 4: the amount paid on conversion keeps the cursor.
describe('the amount paid when the quote becomes an order', () => {
  it('the same field, still focused, from the first figure to the whole amount', () => {
    render(<QuoteConvertBox row={row} chosenTotal={400} onConverted={() => {}} />);
    const field = () => document.getElementById('quote-paid') as HTMLInputElement;
    const before = field();
    before.focus();
    fireEvent.change(before, { target: { value: '1' } });
    expect(field()).toBe(before);
    expect(document.activeElement).toBe(before);
    fireEvent.change(field(), { target: { value: '150' } });
    expect(field()).toBe(before);
    expect(document.activeElement).toBe(before);
    expect(before.value).toBe('150');
  });

  // seen-order-speed-number-fields-task.md, phase 3 (batch 2): a NumberField. Empty is «the deposit»
  // (its placeholder); a 0 typed stays written, so it is not read as the deposit.
  it('empty shows the deposit in grey; ١٠٠ is 100; a 0 typed stays 0', () => {
    render(<QuoteConvertBox row={row} chosenTotal={400} onConverted={() => {}} />);
    const field = document.getElementById('quote-paid') as HTMLInputElement;
    expect(field.type).toBe('text');
    expect(field.value).toBe('');
    expect(field.placeholder).not.toBe('');
    fireEvent.focus(field);
    fireEvent.change(field, { target: { value: '١٠٠' } });
    expect(field.value).toBe('100');
    fireEvent.change(field, { target: { value: '0' } });
    fireEvent.blur(field);
    expect(field.value).toBe('0');
  });
});
