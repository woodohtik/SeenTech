// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import InvoiceNumberingSetting from './InvoiceNumberingSetting';

// seen-quickstart-settings-invoice-numbers-task.md, phase 3: «ترقيم الفواتير» at the top of «تخطيط الفاتورة».
let info: Record<string, unknown>;
const rpc = vi.fn();
const confirm = vi.fn(async () => true);
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${JSON.stringify(o)}` : k) }) }));
vi.mock('../../contexts/ConfirmContext', () => ({ useConfirm: () => ({ confirm }) }));
vi.mock('../../lib/supabase/client', () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...a) } }));

beforeEach(() => {
  info = { last_issued: 144, reserved_to: null, next: 145, min_allowed: 145, can_change: true };
  rpc.mockReset();
  rpc.mockImplementation(async (name: string, args?: { p_start: number }) => {
    if (name === 'get_invoice_numbering') return { data: info, error: null };
    info = { ...info, next: args!.p_start };
    return { data: { previous: 145, next: args!.p_start, min_allowed: 145 }, error: null };
  });
  confirm.mockClear();
});
afterEach(cleanup);

const field = () => screen.getByLabelText('settings_page.invoice_numbering.start_label') as HTMLInputElement;
const save = () => screen.getByRole('button', { name: 'settings_page.invoice_numbering.save' });

describe('InvoiceNumberingSetting', () => {
  // Founder's ruling (12 Dec): each cashier device reserves 20 numbers for offline sales when the
  // POS opens, from the same counter, so the first online invoice can come after them -- said on the card.
  it('says a cashier device reserves numbers for offline sales, to whoever sees the card', async () => {
    render(<InvoiceNumberingSetting />);
    expect(await screen.findByText('settings_page.invoice_numbering.offline_note:{"size":20}')).toBeTruthy();
    cleanup();
    info = { ...info, can_change: false };
    render(<InvoiceNumberingSetting />);
    expect(await screen.findByText('settings_page.invoice_numbering.offline_note:{"size":20}')).toBeTruthy();
  });

  it('the last invoice, the next one and the lowest start allowed', async () => {
    render(<InvoiceNumberingSetting />);
    expect(await screen.findByText('INV-144')).toBeTruthy();
    expect(screen.getByText('INV-145')).toBeTruthy();
    expect(screen.getByText('145')).toBeTruthy();
  });

  it('a number below the last invoice is refused before saving', async () => {
    render(<InvoiceNumberingSetting />);
    fireEvent.change(await screen.findByLabelText('settings_page.invoice_numbering.start_label'), { target: { value: '5' } });
    expect(screen.getByRole('alert').textContent).toBe('settings_page.invoice_numbering.error_below:{"last":144}');
    expect(field().getAttribute('aria-invalid')).toBe('true');
    expect((save() as HTMLButtonElement).disabled).toBe(true);
  });

  it('1000: the preview, the warning, then the save, and the next becomes INV-1000', async () => {
    render(<InvoiceNumberingSetting />);
    fireEvent.change(await screen.findByLabelText('settings_page.invoice_numbering.start_label'), { target: { value: '1000' } });
    expect(screen.getByText('settings_page.invoice_numbering.preview:{"first":"INV-1000","second":"INV-1001"}')).toBeTruthy();
    fireEvent.click(save());
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('set_invoice_number_start', { p_start: 1000 }));
    expect(confirm).toHaveBeenCalledWith(expect.objectContaining({ description: 'settings_page.invoice_numbering.confirm:{"start":1000}' }));
    expect(await screen.findByText('INV-1000')).toBeTruthy();
  });

  it('without settings.tax: the numbers only, no field', async () => {
    info = { ...info, can_change: false };
    render(<InvoiceNumberingSetting />);
    expect(await screen.findByText('INV-144')).toBeTruthy();
    expect(screen.queryByLabelText('settings_page.invoice_numbering.start_label')).toBeNull();
  });

  it('the server\'s refusal is shown', async () => {
    rpc.mockImplementation(async (name: string) => name === 'get_invoice_numbering'
      ? { data: info, error: null }
      : { data: null, error: { message: 'الرقم داخل أرقام محجوزة لجهاز يبيع بدون إنترنت (حتى 1021)' } });
    render(<InvoiceNumberingSetting />);
    fireEvent.change(await screen.findByLabelText('settings_page.invoice_numbering.start_label'), { target: { value: '2000' } });
    fireEvent.click(save());
    expect((await screen.findByRole('alert')).textContent).toContain('محجوزة لجهاز');
  });
});
