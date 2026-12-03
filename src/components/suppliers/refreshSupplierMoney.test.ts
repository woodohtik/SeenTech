import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { QueryClient } from '@tanstack/react-query';
import { refreshSupplierMoney } from './refreshSupplierMoney';

// seen-live-audit-round3-2026-12-03-task.md M1: after a purchase order, a
// payment voucher or a return, the suppliers table kept its old numbers
// ("settled in full" while the shop owed 120) until the page was reloaded.
// Every money move refreshes the supplier list, its table page and the
// documents list.
describe('refreshSupplierMoney', () => {
  it('marks the suppliers, the table page and the documents as stale', () => {
    const qc = new QueryClient();
    const spy = vi.spyOn(qc, 'invalidateQueries');
    refreshSupplierMoney(qc, 't1');
    const keys = spy.mock.calls.map((c) => JSON.stringify((c[0] as { queryKey: unknown }).queryKey));
    expect(keys).toEqual(expect.arrayContaining([
      JSON.stringify(['suppliers', 't1']),
      JSON.stringify(['suppliers_page', 't1']),
      JSON.stringify(['purchase_orders', 't1']),
    ]));
  });
});

describe('the suppliers screen refreshes after every money move', () => {
  const src = readFileSync('src/components/Suppliers.tsx', 'utf8');
  const after = (marker: string) => src.slice(src.indexOf(marker), src.indexOf(marker) + 1000);

  it('after a payment voucher', () => {
    expect(after('<PaymentVoucherModal')).toContain('refreshSupplierMoney(queryClient, tenantId)');
  });
  it('after a purchase order or a return', () => {
    expect(after('<PurchaseOrders')).toContain('refreshSupplierMoney(queryClient, tenantId)');
  });
  it('after a move from the statement', () => {
    expect(after('<SupplierLedger')).toContain('refreshSupplierMoney(queryClient, tenantId)');
  });
});
