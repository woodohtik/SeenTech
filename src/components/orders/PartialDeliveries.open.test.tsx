// @vitest-environment jsdom
/**
 * seen-live-audit-round5-2026-12-03-task.md, M2 (founder question 2): in a
 * men's tailoring shop «تسليم جزئي» only changed the status -- nothing said
 * which pieces went. The status menu now opens this window, and the order
 * becomes «تسليم جزئي» once a delivery note is saved.
 */
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.fn(async (name: string, _args?: unknown) => name === 'order_delivery_remaining'
  ? { data: [{ line_id: 'l1', size: null, qty: 2 }], error: null }
  : { data: null, error: null });
const chain: Record<string, unknown> = {};
for (const k of ['select', 'eq']) chain[k] = () => chain;
chain.order = async () => ({ data: [], error: null });
vi.mock('../../lib/supabase/client', () => ({ supabase: { rpc: (n: string, a: unknown) => rpc(n, a as never), from: () => chain } }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));
vi.mock('../../contexts/ToastContext', () => ({ useToast: () => ({ success: vi.fn(), handleError: vi.fn() }) }));

import { PartialDeliveries } from './PartialDeliveries';

afterEach(() => { cleanup(); rpc.mockClear(); });
const order = { id: 'o1', orderNumber: 27, customerName: 'عميل', items: [{ id: 'l1', garmentType: 'ثوب' }] };

describe('partial delivery from the status menu', () => {
  it('opens by itself when asked, and reports back once a note is saved', async () => {
    const onRecorded = vi.fn();
    render(<PartialDeliveries order={order} shopName="محل" canDeliver openNow onRecorded={onRecorded} onDismiss={() => {}} />);
    // A NumberField (seen-order-speed-number-fields-task.md, phase 3): ١ typed is 1.
    await screen.findAllByRole('textbox');
    const box = document.querySelector<HTMLInputElement>('input[id^="dl-"]:not(#dl-receiver)')!;
    expect(box.inputMode).toBe('numeric');
    fireEvent.focus(box);
    fireEvent.change(box, { target: { value: '١' } });
    expect(box.value).toBe('1');
    fireEvent.click(screen.getByRole('button', { name: 'orders.deliveries.save' }));
    await waitFor(() => expect(onRecorded).toHaveBeenCalled());
    expect(rpc).toHaveBeenCalledWith('record_partial_delivery', expect.objectContaining({ p_lines: [{ line_id: 'l1', size: null, qty: 1 }] }));
  });

  it('closing it without saving changes nothing', async () => {
    const onDismiss = vi.fn(); const onRecorded = vi.fn();
    render(<PartialDeliveries order={order} shopName="محل" canDeliver openNow onRecorded={onRecorded} onDismiss={onDismiss} />);
    await screen.findAllByRole('textbox');
    fireEvent.click(screen.getAllByRole('button', { name: 'common.close' })[0]);
    expect(onDismiss).toHaveBeenCalled();
    expect(onRecorded).not.toHaveBeenCalled();
  });
});
