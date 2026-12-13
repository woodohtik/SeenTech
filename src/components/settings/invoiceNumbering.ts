/**
 * «ترقيم الفواتير» (seen-quickstart-settings-invoice-numbers-task.md, phase 3):
 * what get_invoice_numbering returns, and what is wrong with a start number
 * before it is saved. The same rule as set_invoice_number_start, which checks
 * again under a lock.
 */
export interface InvoiceNumbering {
  last_issued: number | null;
  reserved_to: number | null;
  next: number;
  min_allowed: number;
  can_change: boolean;
}

export type StartProblem =
  | { kind: 'empty' }
  | { kind: 'digits' }
  | { kind: 'range' }
  | { kind: 'below'; last: number }
  | { kind: 'reserved'; to: number };

export const MAX_INVOICE_START = 999_999_999;

export function startProblem(input: string, info: InvoiceNumbering): StartProblem | null {
  const text = input.trim();
  if (!text) return { kind: 'empty' };
  if (!/^\d+$/.test(text)) return { kind: 'digits' };
  const n = Number(text);
  if (n < 1 || n > MAX_INVOICE_START) return { kind: 'range' };
  if (n >= info.min_allowed) return null;
  const last = info.last_issued ?? 0;
  if (info.reserved_to != null && n <= info.reserved_to && n > last) return { kind: 'reserved', to: info.reserved_to };
  return { kind: 'below', last };
}
