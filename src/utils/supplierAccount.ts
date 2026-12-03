/**
 * A supplier's account from its ledger lines (supplier_transactions).
 *
 * - purchases: everything that added to what the shop owes (orders and an
 *   opening balance).
 * - paid: money only (payment vouchers).
 * - returned: goods sent back and other reductions that were not money.
 * - balance: what the shop still owes; below zero the supplier owes the shop.
 *
 * seen-live-audit-round3-2026-12-03-task.md M4: a return used to show as
 * money paid.
 */
export interface SupplierLedgerLine {
  type: string;
  credit: number | string | null;
  debit: number | string | null;
}

export interface SupplierAccountTotals {
  purchases: number;
  paid: number;
  returned: number;
  balance: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function supplierAccountTotals(lines: SupplierLedgerLine[]): SupplierAccountTotals {
  let purchases = 0, paid = 0, returned = 0;
  for (const l of lines) {
    purchases += Number(l.credit || 0);
    const debit = Number(l.debit || 0);
    if (l.type === 'payment') paid += debit; else returned += debit;
  }
  return {
    purchases: round2(purchases),
    paid: round2(paid),
    returned: round2(returned),
    balance: round2(purchases - paid - returned),
  };
}

export type SupplierAccountStatus = 'shop_credit' | 'settled' | 'due' | 'high_due';

export function supplierAccountStatus(balance: number): SupplierAccountStatus {
  if (balance < 0) return 'shop_credit';
  if (balance === 0) return 'settled';
  return balance > 10000 ? 'high_due' : 'due';
}
