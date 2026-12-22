// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

vi.mock('react-i18next', async (orig) => ({ ...(await orig<typeof import('react-i18next')>()), useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o?.name !== undefined ? `${k}:${o.name}` : k), i18n: { language: 'ar' } }) }));
const toast = { error: vi.fn(), formError: vi.fn(), success: vi.fn() };
vi.mock('../../../contexts/ToastContext', () => ({ useToast: () => toast }));
const inserted = vi.fn();
const looked = vi.fn();
let same: any[] = [];
vi.mock('../../../lib/supabase/client', () => ({
  supabase: {
    from: () => ({
      insert: (row: any) => { inserted(row); return { select: () => ({ single: async () => ({ data: { ...row, id: 'new-1' }, error: null }) }) }; },
      select: () => ({ eq: (_c: string, tenant: string) => ({ in: (_p: string, phones: string[]) => ({ limit: async () => { looked(tenant, phones); return { data: same, error: null }; } }) }) }),
    }),
  },
}));

import { InlineNewCustomer } from './InlineNewCustomer';

// seen-order-inline-customer-task.md, item 1: «عميل جديد» on the order's page, in the customer's own box -- no window.
beforeEach(() => { same = []; });
afterEach(() => { cleanup(); vi.clearAllMocks(); });
const show = (query = '') => {
  const onAdded = vi.fn(); const onCancel = vi.fn(); const onPick = vi.fn();
  render(<form onSubmit={(e) => { e.preventDefault(); orderSaved(); }}><InlineNewCustomer tenantId="t1" query={query} onAdded={onAdded} onCancel={onCancel} onPick={onPick} /></form>);
  return { onAdded, onCancel, onPick };
};
const orderSaved = vi.fn();
const name = () => screen.getByRole('textbox', { name: 'orders.quick_customer.name' }) as HTMLInputElement;
const phone = () => screen.getByRole('textbox', { name: 'orders.quick_customer.phone' }) as HTMLInputElement;
const add = () => screen.getByRole('button', { name: 'orders.inline_customer.add' });
const org = () => screen.getByRole('button', { name: 'orders.inline_customer.org' });

describe('InlineNewCustomer', () => {
  it('in the customer\'s box: «عميل جديد», the name and the mobile, «مؤسسة؟», «إضافة» and ×; the cursor in the name', () => {
    show();
    const box = screen.getByRole('group', { name: 'orders.pick.new_customer' });
    expect(box.contains(name()) && box.contains(phone()) && box.contains(org()) && box.contains(add())).toBe(true);
    expect(screen.getByRole('button', { name: 'orders.inline_customer.cancel' })).toBeTruthy();
    expect(document.activeElement).toBe(name());
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('what was typed in the search: digits are the mobile, anything else the name', () => {
    show('0551234567');
    expect([name().value, phone().value]).toEqual(['', '0551234567']);
    cleanup();
    show('سالم');
    expect([name().value, phone().value]).toEqual(['سالم', '']);
  });

  it('«إضافة» saves as the window did and hands the customer on; the order is not saved', async () => {
    const { onAdded } = show();
    fireEvent.change(name(), { target: { value: 'سالم العتيبي' } });
    fireEvent.change(phone(), { target: { value: '0551234567' } });
    fireEvent.click(add());
    await waitFor(() => expect(onAdded).toHaveBeenCalled());
    expect(looked).toHaveBeenCalledWith('t1', ['+966551234567', '0551234567']);
    expect(inserted.mock.calls[0][0]).toMatchObject({ name: 'سالم العتيبي', phone: '+966551234567', tenant_id: 't1', company_name: null, vat_number: null, is_test: false });
    expect(onAdded.mock.calls[0][0]).toMatchObject({ id: 'new-1', name: 'سالم العتيبي' });
    expect(orderSaved).not.toHaveBeenCalled();
  });

  it('Enter in the mobile is «إضافة»; Enter in the name goes to the mobile -- neither saves the order', async () => {
    const { onAdded } = show();
    fireEvent.change(name(), { target: { value: 'سالم' } });
    fireEvent.keyDown(name(), { key: 'Enter' });
    expect(document.activeElement).toBe(phone());
    fireEvent.change(phone(), { target: { value: '0551234567' } });
    fireEvent.keyDown(phone(), { key: 'Enter' });
    await waitFor(() => expect(onAdded).toHaveBeenCalled());
    expect(orderSaved).not.toHaveBeenCalled();
  });

  it('a field wrong or missing: said under it, in the box; nothing saved', async () => {
    show();
    fireEvent.change(phone(), { target: { value: '12' } });
    await act(async () => { fireEvent.click(add()); });
    expect(name().getAttribute('aria-invalid')).toBe('true');
    expect(phone().getAttribute('aria-invalid')).toBe('true');
    expect(document.getElementById(name().getAttribute('aria-describedby')!)!.textContent).toBeTruthy();
    expect(inserted).not.toHaveBeenCalled();
  });

  it('× and Esc go back to the search; nothing is saved', () => {
    const { onCancel } = show();
    fireEvent.click(screen.getByRole('button', { name: 'orders.inline_customer.cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    const esc = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    name().dispatchEvent(esc);
    expect(onCancel).toHaveBeenCalledTimes(2);
    expect(esc.defaultPrevented, 'the page does not leave on it').toBe(true);
    expect(inserted).not.toHaveBeenCalled();
  });

  it('«مؤسسة؟»: its fields under the box, no window; Esc closes them and keeps what was typed; saved as an organisation', async () => {
    const { onAdded } = show();
    expect(org().getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(org());
    expect(org().getAttribute('aria-expanded')).toBe('true');
    const panel = document.querySelector('[data-inline-customer-org]')!;
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.change(screen.getByLabelText('orders.quick_customer.org_name'), { target: { value: 'مؤسسة العتيبي' } });
    fireEvent.change(screen.getByLabelText('orders.quick_customer.trn'), { target: { value: '310123456700003' } });
    fireEvent.keyDown(screen.getByLabelText('orders.quick_customer.org_name'), { key: 'Escape' });
    expect(document.querySelector('[data-inline-customer-org]')).toBeNull();
    expect(panel.isConnected).toBe(false);
    fireEvent.click(org());
    expect((screen.getByLabelText('orders.quick_customer.org_name') as HTMLInputElement).value).toBe('مؤسسة العتيبي');
    fireEvent.change(name(), { target: { value: 'سالم' } });
    fireEvent.change(phone(), { target: { value: '0551234567' } });
    fireEvent.click(add());
    await waitFor(() => expect(onAdded).toHaveBeenCalled());
    expect(inserted.mock.calls[0][0]).toMatchObject({ company_name: 'مؤسسة العتيبي', vat_number: '310123456700003' });
  });

  it('a press outside the organisation\'s fields closes them', () => {
    show();
    fireEvent.click(org());
    fireEvent.mouseDown(document.body);
    expect(document.querySelector('[data-inline-customer-org]')).toBeNull();
  });

  it('a mobile another customer has: said under it, with «اختره» to choose them; nothing saved', async () => {
    same = [{ id: 'c9', name: 'سالم القديم', phone: '+966551234567', company_name: null, measurements: { length: 140 } }];
    const { onPick, onAdded } = show();
    fireEvent.change(name(), { target: { value: 'سالم' } });
    fireEvent.change(phone(), { target: { value: '0551234567' } });
    await act(async () => { fireEvent.click(add()); });
    expect(screen.getByText('orders.inline_customer.phone_taken:سالم القديم')).toBeTruthy();
    expect(phone().getAttribute('aria-invalid')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'orders.inline_customer.choose' }));
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ id: 'c9', name: 'سالم القديم', measurements: { length: 140 } }));
    expect(inserted).not.toHaveBeenCalled();
    expect(onAdded).not.toHaveBeenCalled();
  });
});
