// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

// seen-readiness-fixes-task.md P4 (OPERATIONS-06; founder question 5).
const db = vi.hoisted(() => ({ tables: {} as Record<string, any>, rpc: vi.fn() }));
vi.mock('../lib/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      const result = { data: db.tables[table] ?? null, error: null };
      const q: any = {
        select: () => q, eq: () => q, order: () => q,
        maybeSingle: async () => ({ data: Array.isArray(result.data) ? result.data[0] ?? null : result.data, error: null }),
        then: (ok: any, ko: any) => Promise.resolve(result).then(ok, ko),
      };
      return q;
    },
    rpc: db.rpc,
  },
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));
const toasts = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }));
vi.mock('../contexts/ToastContext', () => ({ useToast: () => toasts }));

import OrderEditDialog from './OrderEditDialog';

const order = (over: any = {}) => ({
  id: 'o1', kind: 'tailoring', status: 'measurements_taken', notes: 'قديم', delivery_date: '2026-12-01T09:00:00Z',
  assigned_tailor_id: null, fabric_deducted_at: null, total_amount: 230, paid_amount: 50, ...over,
});
const line = { id: 'l1', garment_type: 'ثوب', quantity: 1, price: 200, fabric_id: 'f1', consumed_meters: 3, measurements: { length: 140 } };

beforeEach(() => {
  db.tables = { orders: order(), order_items: [line], tax_invoices: null, staff: [{ id: 's1', name: 'خياط' }] };
  db.rpc.mockReset().mockResolvedValue({ data: { changed: ['x'] }, error: null });
  toasts.error.mockReset(); toasts.success.mockReset();
});
afterEach(cleanup);

test('before cutting: a new quantity and price go to the server with the reason, the cloth follows the quantity', async () => {
  render(<OrderEditDialog orderId="o1" tenantId="t1" onClose={() => {}} onSaved={() => {}} />);
  const qty = await screen.findByLabelText('orders.edit_quantity');
  fireEvent.change(qty, { target: { value: '2' } });
  fireEvent.change(screen.getByLabelText('orders.edit_price'), { target: { value: '150' } });
  fireEvent.click(screen.getByText('orders.edit_save'));
  expect(toasts.error).toHaveBeenCalledWith('orders.edit_reason_required'); // no reason yet
  fireEvent.change(screen.getByPlaceholderText('orders.edit_reason_placeholder'), { target: { value: 'أضاف ثوباً' } });
  fireEvent.click(screen.getByText('orders.edit_save'));
  await waitFor(() => expect(db.rpc).toHaveBeenCalled());
  const [fn, args] = db.rpc.mock.calls[0];
  expect(fn).toBe('update_tailoring_order');
  expect(args.p_reason).toBe('أضاف ثوباً');
  expect(args.p_items).toEqual([expect.objectContaining({ garment_type: 'ثوب', quantity: 2, price: 150, consumed_meters: 6, fabric_id: 'f1', measurements: { length: 140 } })]);
});

test('after cutting the lines are locked; the notes still change, with no items sent', async () => {
  db.tables.orders = order({ fabric_deducted_at: '2026-11-22T08:00:00Z' });
  render(<OrderEditDialog orderId="o1" tenantId="t1" onClose={() => {}} onSaved={() => {}} />);
  expect(await screen.findByText('orders.edit_lines_locked_cut')).toBeTruthy();
  expect((screen.getByLabelText('orders.edit_quantity') as HTMLInputElement).disabled).toBe(true);
  fireEvent.change(screen.getByDisplayValue('قديم'), { target: { value: 'جديد' } });
  fireEvent.click(screen.getByText('orders.edit_save'));
  await waitFor(() => expect(db.rpc).toHaveBeenCalled());
  expect(db.rpc.mock.calls[0][1]).toMatchObject({ p_items: null, p_changes: { notes: 'جديد' } });
});

test('an order with a tax invoice says its amount changes by a credit note', async () => {
  db.tables.tax_invoices = { id: 'inv1' };
  render(<OrderEditDialog orderId="o1" tenantId="t1" onClose={() => {}} onSaved={() => {}} />);
  expect(await screen.findByText('orders.edit_lines_locked_invoice')).toBeTruthy();
});

// seen-order-speed-number-fields-task.md, phase 3 (batch 1): the line's quantity and price are NumberFields.
test('a line priced 0 opens empty with «0.00»; ١٢٠ typed is 120; the quantity cleared comes back to 1', async () => {
  db.tables.order_items = [{ ...line, price: 0 }];
  render(<OrderEditDialog orderId="o1" tenantId="t1" onClose={() => {}} onSaved={() => {}} />);
  const qty = await screen.findByLabelText('orders.edit_quantity') as HTMLInputElement;
  const price = screen.getByLabelText('orders.edit_price') as HTMLInputElement;
  expect(price.type).toBe('text');
  expect(price.value).toBe('');
  expect(price.placeholder).toBe('0.00');
  expect(qty.value).toBe('1');
  fireEvent.focus(price);
  fireEvent.change(price, { target: { value: '١٢٠' } });
  fireEvent.blur(price);
  fireEvent.focus(qty);
  fireEvent.change(qty, { target: { value: '' } });
  fireEvent.blur(qty);
  expect(qty.value).toBe('1');
  fireEvent.change(screen.getByPlaceholderText('orders.edit_reason_placeholder'), { target: { value: 'سعر' } });
  fireEvent.click(screen.getByText('orders.edit_save'));
  await waitFor(() => expect(db.rpc).toHaveBeenCalled());
  expect(db.rpc.mock.calls[0][1].p_items).toEqual([expect.objectContaining({ quantity: 1, price: 120 })]);
});

// seen-order-invoice-note-task.md, phase 3: the note on the invoice, under the notes.
test('before the invoice: the note on the invoice changes and goes to the server; left as it was, it is not sent', async () => {
  db.tables.orders = order({ invoice_note: 'الاستلام بعد العيد' });
  render(<OrderEditDialog orderId="o1" tenantId="t1" onClose={() => {}} onSaved={() => {}} />);
  const note = await screen.findByLabelText('orders.invoice_note.label') as HTMLTextAreaElement;
  expect(note.value).toBe('الاستلام بعد العيد');
  expect(note.readOnly).toBe(false);
  expect(note.maxLength).toBe(200);
  fireEvent.click(screen.getByText('orders.edit_save'));
  await waitFor(() => expect(db.rpc).toHaveBeenCalledTimes(1));
  expect(db.rpc.mock.calls[0][1].p_changes).not.toHaveProperty('invoice_note');
  fireEvent.change(note, { target: { value: 'التسليم قبل الخميس' } });
  fireEvent.click(screen.getByText('orders.edit_save'));
  await waitFor(() => expect(db.rpc).toHaveBeenCalledTimes(2));
  expect(db.rpc.mock.calls[1][1].p_changes).toMatchObject({ invoice_note: 'التسليم قبل الخميس' });
});

test('after the invoice: the note on the invoice is read only, says why, and is never sent', async () => {
  db.tables.orders = order({ invoice_note: 'الاستلام بعد العيد' });
  db.tables.tax_invoices = { id: 'inv1' };
  render(<OrderEditDialog orderId="o1" tenantId="t1" onClose={() => {}} onSaved={() => {}} />);
  const note = await screen.findByLabelText('orders.invoice_note.label') as HTMLTextAreaElement;
  expect(note.readOnly).toBe(true);
  expect(document.getElementById(note.getAttribute('aria-describedby')!)!.textContent).toBe('orders.invoice_note.locked');
  fireEvent.change(note, { target: { value: 'غيرها' } });
  fireEvent.click(screen.getByText('orders.edit_save'));
  await waitFor(() => expect(db.rpc).toHaveBeenCalled());
  expect(db.rpc.mock.calls[0][1].p_changes).not.toHaveProperty('invoice_note');
});

// seen-order-inline-customer-task.md, item 3: editing an order's lines sends each line's attributes back as they were --
// update_tailoring_order stores what it is sent, so the photos of «إضافات أخرى» are not lost.
test('a line\'s photos of its additions go back with it when its quantity changes', async () => {
  db.tables.order_items = [{ ...line, attributes: { additions_images: ['t1/o1/a.webp'], quantityUnit: 'piece' } }];
  render(<OrderEditDialog orderId="o1" tenantId="t1" onClose={() => {}} onSaved={() => {}} />);
  fireEvent.change(await screen.findByLabelText('orders.edit_quantity'), { target: { value: '2' } });
  fireEvent.change(screen.getByPlaceholderText('orders.edit_reason_placeholder'), { target: { value: 'ثوب ثاني' } });
  fireEvent.click(screen.getByText('orders.edit_save'));
  await waitFor(() => expect(db.rpc).toHaveBeenCalled());
  expect(db.rpc.mock.calls[0][1].p_items[0].attributes).toEqual({ additions_images: ['t1/o1/a.webp'], quantityUnit: 'piece' });
});
