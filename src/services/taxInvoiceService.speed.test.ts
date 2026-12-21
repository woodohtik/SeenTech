import { describe, expect, it, vi } from 'vitest';

// seen-full-live-test-2026-12-13-task.md, س1: «تم حفظ الطلب» shows the invoice; after the invoice row its branch, its
// maker, its lines and its offers were read one after another. They start together now.
const started: string[] = [];
const waiting: Array<() => void> = [];
const rows: Record<string, unknown> = {
  tenants: { id: 't1', name: 'محل' },
  tax_invoices: { id: 'inv-1', order_id: 'o1', tenant_id: 't1', invoice_number: 'INV-162', created_by: 'st1', total_amount: 150, paid_amount: 150, notes: null, items: [] },
  orders: { branch_id: 'b1', tracking_token: null, notes: null, applied_offers: [{ id: 'off' }] },
  branches: { name: 'الرئيسي' },
  staff: { name: 'الفوز' },
  order_items: [],
};
const query = (table: string) => {
  const q: any = {};
  for (const m of ['select', 'eq', 'order', 'in']) q[m] = () => q;
  const answer = () => new Promise((resolve) => {
    started.push(table);
    const go = () => resolve({ data: rows[table], error: null });
    if (['tenants', 'tax_invoices', 'orders'].includes(table)) go(); else waiting.push(go);
  });
  q.maybeSingle = answer;
  q.then = (ok: any, bad: any) => answer().then(ok, bad);
  return q;
};
vi.mock('../lib/supabase/client', () => ({ supabase: { from: (t: string) => query(t) } }));

import { fetchTaxInvoiceForOrder } from './taxInvoiceService';

describe('the saved order\'s invoice', () => {
  it('its branch, maker and lines are asked for before any of them answers', async () => {
    const reading = fetchTaxInvoiceForOrder('t1', 'o1');
    await vi.waitFor(() => expect(started).toEqual(expect.arrayContaining(['branches', 'staff', 'order_items'])));
    expect(waiting).toHaveLength(3); // all three asked, none answered yet
    waiting.forEach((go) => go());
    const res = await reading;
    expect(res?.invoice.invoiceNumber).toBe('INV-162');
    expect(res?.invoice.branchName).toBe('الرئيسي');
  });

  // seen-order-invoice-note-task.md: the note is the invoice's own copy, never the order's as it is now.
  it('the note on the invoice is read from the invoice; an invoice from before has none', async () => {
    waiting.length = 0; // the test before answered its own
    rows.tax_invoices = { ...(rows.tax_invoices as object), notes: '__INVOICE_EXT_METADATA__:{"items":[],"invoice_note":"الاستلام بعد العيد"}' };
    rows.orders = { ...(rows.orders as object), invoice_note: 'غيرها' };
    const reading = fetchTaxInvoiceForOrder('t1', 'o1');
    await vi.waitFor(() => expect(waiting.length).toBe(3));
    waiting.splice(0).forEach((go) => go());
    expect((await reading)?.invoice.invoiceNote).toBe('الاستلام بعد العيد');
    rows.tax_invoices = { ...(rows.tax_invoices as object), notes: null };
    const old = fetchTaxInvoiceForOrder('t1', 'o1');
    await vi.waitFor(() => expect(waiting.length).toBe(3));
    waiting.splice(0).forEach((go) => go());
    expect((await old)?.invoice.invoiceNote).toBeUndefined();
  });
});
