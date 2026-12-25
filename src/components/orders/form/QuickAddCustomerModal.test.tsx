// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

vi.mock('react-i18next', async (orig) => ({ ...(await orig<typeof import('react-i18next')>()), useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));
vi.mock('../../../lib/direction', async (orig) => ({ ...(await orig<typeof import('../../../lib/direction')>()), isRtlLang: () => true }));
const toast = { error: vi.fn(), formError: vi.fn(), success: vi.fn() };
vi.mock('../../../contexts/ToastContext', () => ({ useToast: () => toast }));
const inserted = vi.fn();
vi.mock('../../../lib/supabase/client', () => ({
  supabase: {
    from: () => ({
      insert: (row: any) => { inserted(row); return { select: () => ({ single: async () => ({ data: { ...row, id: 'new-1' }, error: null }) }) }; },
    }),
  },
}));

const celebrate = vi.fn(async (..._a: unknown[]) => null);
vi.mock('../../celebrate/celebrate', () => ({ celebrate: (...a: unknown[]) => celebrate(...a) }));

import QuickAddCustomerModal from './QuickAddCustomerModal';

afterEach(() => { cleanup(); inserted.mockClear(); celebrate.mockClear(); Object.values(toast).forEach((f) => f.mockClear()); });
const show = (props: Partial<React.ComponentProps<typeof QuickAddCustomerModal>> = {}) => {
  const onAdded = vi.fn(); const onClose = vi.fn();
  render(<QuickAddCustomerModal tenantId="t1" onAdded={onAdded} onClose={onClose} {...props} />);
  return { onAdded, onClose };
};
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(new RegExp(label)), { target: { value } });
const save = (name = 'orders.quick_customer.save_to_order') => fireEvent.click(screen.getByRole('button', { name }));

// seen-order-flow-customer-first-task.md, phase 2 (question 5).
describe('«عميل جديد»: the short window', () => {
  it('has the name, the mobile, the organisation tick and the notes -- and no measurements', () => {
    show();
    expect(screen.getByRole('dialog', { name: 'orders.quick_customer.title' })).toBeTruthy();
    expect(screen.getByLabelText(/orders\.quick_customer\.name/)).toBeTruthy();
    expect(screen.getByLabelText(/orders\.quick_customer\.phone/)).toBeTruthy();
    expect(screen.getByLabelText('orders.quick_customer.notes')).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'orders.quick_customer.is_org' })).toBeTruthy();
    // The organisation's fields are not there until it is ticked.
    expect(screen.queryByLabelText('orders.quick_customer.org_name')).toBeNull();
    expect(screen.queryByLabelText('orders.quick_customer.trn')).toBeNull();
    expect(document.querySelector('[id^="thobe-field-"], [data-measurement-key], input[name^="measurements"]')).toBeNull();
  });

  it('starts from what was typed in the search', () => {
    show({ initialName: 'سلمان العتيبي' });
    expect((screen.getByLabelText(/orders\.quick_customer\.name/) as HTMLInputElement).value).toBe('سلمان العتيبي');
  });

  it('saved: «مبروك» asked for the first customer (seen-first-time-celebrations-task.md)', async () => {
    celebrate.mockClear();
    show();
    type('orders\\.quick_customer\\.name', 'فهد العتيبي');
    type('orders\\.quick_customer\\.phone', '0509876543');
    save();
    await waitFor(() => expect(celebrate).toHaveBeenCalledWith('first_customer'));
  });

  it('a person: saved with the name and the mobile alone, then handed on', async () => {
    const { onAdded } = show();
    type('orders\\.quick_customer\\.name', 'فهد العتيبي');
    type('orders\\.quick_customer\\.phone', '0509876543');
    save();
    await waitFor(() => expect(onAdded).toHaveBeenCalled());
    const row = inserted.mock.calls[0][0];
    expect(row).toMatchObject({ name: 'فهد العتيبي', tenant_id: 't1', company_name: null, vat_number: null, is_test: false });
    expect(String(row.phone).replace(/\D/g, '')).toMatch(/509876543$/);
    expect(onAdded.mock.calls[0][0]).toMatchObject({ id: 'new-1', name: 'فهد العتيبي', isB2B: false });
  });

  it('an organisation: its name, tax number and address are shown and saved', async () => {
    const { onAdded } = show();
    type('orders\\.quick_customer\\.name', 'مؤسسة الأناقة');
    type('orders\\.quick_customer\\.phone', '0560001122');
    fireEvent.click(screen.getByRole('checkbox', { name: 'orders.quick_customer.is_org' }));
    type('orders\\.quick_customer\\.org_name', 'الأناقة للزي الموحد');
    type('orders\\.quick_customer\\.trn', '310123456700003');
    type('orders\\.quick_customer\\.address', 'جدة، حي الروضة');
    save();
    await waitFor(() => expect(onAdded).toHaveBeenCalled());
    expect(inserted.mock.calls[0][0]).toMatchObject({ company_name: 'الأناقة للزي الموحد', vat_number: '310123456700003', styles: expect.objectContaining({ address: 'جدة، حي الروضة' }) });
    expect(onAdded.mock.calls[0][0].isB2B).toBe(true);
  });

  it('a tax number that is not 15 digits stops the save (today\'s rule)', async () => {
    const { onAdded } = show();
    type('orders\\.quick_customer\\.name', 'مؤسسة');
    type('orders\\.quick_customer\\.phone', '0560001122');
    fireEvent.click(screen.getByRole('checkbox', { name: 'orders.quick_customer.is_org' }));
    type('orders\\.quick_customer\\.trn', '12345');
    save();
    await waitFor(() => expect(toast.formError).toHaveBeenCalled());
    expect(inserted).not.toHaveBeenCalled();
    expect(onAdded).not.toHaveBeenCalled();
  });

  it('the organisation unticked again: none of its fields is saved', async () => {
    const { onAdded } = show();
    type('orders\\.quick_customer\\.name', 'فهد العتيبي');
    type('orders\\.quick_customer\\.phone', '0509876543');
    const org = screen.getByRole('checkbox', { name: 'orders.quick_customer.is_org' });
    fireEvent.click(org);
    type('orders\\.quick_customer\\.org_name', 'شركة');
    fireEvent.click(org);
    save();
    await waitFor(() => expect(onAdded).toHaveBeenCalled());
    expect(inserted.mock.calls[0][0]).toMatchObject({ company_name: null, vat_number: null });
  });

  it('without a name or a mobile: nothing is saved, and it says what is missing', async () => {
    show();
    save();
    await waitFor(() => expect(toast.formError).toHaveBeenCalled());
    expect(inserted).not.toHaveBeenCalled();
    expect(celebrate).not.toHaveBeenCalled(); // not saved: no «مبروك»
  });

  it('from «الرئيسية» the button saves the customer only', () => {
    show({ forOrder: false });
    expect(screen.getByRole('button', { name: 'orders.quick_customer.save' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'orders.quick_customer.save_to_order' })).toBeNull();
  });
});

// seen-full-live-test-2026-12-13-task.md (golden 05, red): the window sits inside the order's <form>. Its save also
// submitted the order, whose «يرجى إكمال الحقول التالية…» then stayed on screen -- at the bottom since ت6, over the
// tailor window's «تأكيد الإضافة». The window's save is its own.
describe('inside the order\'s form', () => {
  it('saving the new customer does not submit the order', async () => {
    const order = vi.fn((e: React.FormEvent) => e.preventDefault());
    const onAdded = vi.fn();
    render(<form onSubmit={order}><QuickAddCustomerModal tenantId="t1" onAdded={onAdded} onClose={vi.fn()} /></form>);
    type('orders\\.quick_customer\\.name', 'فهد العتيبي');
    type('orders\\.quick_customer\\.phone', '0509876543');
    save();
    await waitFor(() => expect(onAdded).toHaveBeenCalled());
    expect(order).not.toHaveBeenCalled();
  });
  it('nor does a save refused for a missing name', () => {
    const order = vi.fn((e: React.FormEvent) => e.preventDefault());
    render(<form onSubmit={order}><QuickAddCustomerModal tenantId="t1" onAdded={vi.fn()} onClose={vi.fn()} /></form>);
    save();
    expect(order).not.toHaveBeenCalled();
  });
});
