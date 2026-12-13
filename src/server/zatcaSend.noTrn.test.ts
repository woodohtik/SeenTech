import { expect, test, vi } from 'vitest';

// seen-simplified-invoice-no-trn-task.md, Q4: an invoice issued while the shop
// had no VAT number (zatca_status 'no_trn', no ICV) is never sent -- not even
// after the shop adds its number and links ZATCA. The send answers «nothing to
// send» (the queue's not_applicable), without an error and without signing.
const rows: Record<string, any> = {
  zatca_credentials: { certificate: 'c', private_key_encrypted: 'k', secret_encrypted: 's', created_at: '2026-12-01' },
  tax_invoices: { id: 'i1', tenant_id: 't1', icv: null, zatca_uuid: null, signed_xml: null, invoice_hash: null, zatca_status: 'no_trn' },
};
const updates: string[] = [];
function chain(table: string): any {
  const c: any = {
    select: () => c, eq: () => c, not: () => c, in: () => c,
    update: () => { updates.push(table); return c; },
    maybeSingle: async () => ({ data: rows[table] ?? null, error: null }),
    then: (ok: (v: unknown) => void) => ok({ data: null, error: null }),
  };
  return c;
}
vi.mock('./supabase-admin.ts', () => ({ supabaseAdmin: { from: (t: string) => chain(t), rpc: () => Promise.resolve({ data: null, error: null }) } }));

import { classifyZatcaSend } from './zatcaQueue';
import { zatcaSendDocument } from './zatcaSend';

test('an invoice issued without a VAT number is not sent, and that is not an error', async () => {
  const r = await zatcaSendDocument('invoice', 't1', 'order-1');
  expect(r).toEqual({ status: 200, body: { ok: true, status: 'not_applicable', reason: 'no_trn' } });
  expect(updates).toEqual([]);
  expect(classifyZatcaSend(r)).toEqual({ status: 'not_applicable', error: null });
});

test('a credit note on one: the same', async () => {
  rows.sales_returns = { ...rows.tax_invoices, id: 'r1' };
  const r = await zatcaSendDocument('credit_note', 't1', 'r1');
  expect(r.status).toBe(200);
  expect(r.body.status).toBe('not_applicable');
});
