/**
 * What a sale's document is -- one answer for the thermal invoice, the A4
 * invoice, the public link and the sales record
 * (seen-simplified-invoice-no-trn-task.md, phase 3):
 *  - provisional: offline, no reserved invoice number, not a tax invoice (P3.2);
 *  - receipt: «طباعة إيصال», or a shop that turned tax off itself with no tax
 *    on this sale (Q3) -- no tax title, no VAT number line, no QR;
 *  - tax: a simplified tax invoice with the shop's VAT number;
 *  - tax_no_trn: the same simplified tax invoice -- the tax and the QR -- for a
 *    shop without a VAT number, its «الرقم الضريبي:» line left empty (the
 *    founder, 10 December).
 */
export type DocumentKind = 'provisional' | 'receipt' | 'tax' | 'tax_no_trn';

export function documentKind(input: {
  provisional?: boolean;
  /** The «طباعة إيصال» button. */
  asReceipt?: boolean;
  taxEnabled: boolean;
  vatAmount: number;
  vatNumber?: string | null;
}): DocumentKind {
  if (input.provisional) return 'provisional';
  if (input.asReceipt) return 'receipt';
  if (!input.taxEnabled && !(Number(input.vatAmount) > 0)) return 'receipt';
  if (String(input.vatNumber ?? '').trim()) return 'tax';
  return 'tax_no_trn';
}

/** A tax document: the tax lines, the tax title and the QR. */
export const isTaxKind = (kind: DocumentKind): boolean => kind === 'tax' || kind === 'tax_no_trn';
