// @vitest-environment jsdom
/**
 * seen-live-audit-round5-2026-12-03-task.md, M4 (founder question 4): the
 * measurements link went out on WhatsApp only. Next to «أرسل» there is
 * «انسخ الرابط»: a fresh 7-day link, copied.
 */
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.fn(async (_name: string, _args?: unknown) => ({ data: { token: 'tok-123' }, error: null }));
vi.mock('../../lib/supabase/client', () => ({ supabase: { rpc: (n: string, a: unknown) => rpc(n, a) } }));
const success = vi.fn();
vi.mock('../../contexts/ToastContext', () => ({ useToast: () => ({ success, handleError: vi.fn() }) }));

import { MeasurementsLinkItems } from './MeasurementsLinkItems';

afterEach(() => { cleanup(); rpc.mockClear(); });
const t = ((k: string) => k) as any;
const customer = { id: 'c1', name: 'عميل', phone: '+966500000106' } as any;

describe('the measurements link', () => {
  it('copies a fresh link without WhatsApp', async () => {
    const writeText = vi.fn(async () => {});
    Object.assign(navigator, { clipboard: { writeText } });
    const send = vi.fn();
    render(<MeasurementsLinkItems customer={customer} t={t} onPicked={() => {}} sendMeasurementsLink={send} />);
    fireEvent.click(screen.getByRole('button', { name: /customers.copy_measurements_link/ }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/measurements/tok-123`));
    expect(rpc).toHaveBeenCalledWith('issue_measurements_link', { p_customer_id: 'c1' });
    expect(send).not.toHaveBeenCalled();
  });

  it('still sends it on WhatsApp', () => {
    const send = vi.fn();
    render(<MeasurementsLinkItems customer={customer} t={t} onPicked={() => {}} sendMeasurementsLink={send} />);
    fireEvent.click(screen.getByRole('button', { name: /customers.send_measurements_link/ }));
    expect(send).toHaveBeenCalledWith(customer);
  });
});
