/**
 * seen-b2b-tax-invoice-official-task.md, phase 2: the seller and the buyer of a tax
 * invoice for a business, as the invoice prints them. Only real data: an empty
 * field stays empty (no «Seen System Brand», no «Guest Client», no default
 * «المملكة العربية السعودية»).
 */
import { formatNationalAddress, nationalAddressFrom, shortAddressLine, type NationalAddress } from '../../shared/nationalAddress';
import { groupedIban, isValidSaudiIban } from '../../shared/vat';

export interface InvoiceParty {
  name: string;
  vatNumber: string;
  crNumber: string;
  /** The national address in one line; '' when there is none. */
  address: string;
}

export interface InvoiceSeller extends InvoiceParty {
  /** The header's short line: city, district, postal code. */
  headerLine: string;
  phone: string;
  logoUrl?: string;
  /** Grouped by four; '' unless the shop saved a valid one (Q4). */
  iban: string;
  bankName: string;
}

/** What a tax invoice for a business carries beyond TaxInvoice: the buyer's CR and national address. */
export type InvoiceBuyerExtras = { b2bCr?: string; b2bAddress?: NationalAddress | null };

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : v == null ? '' : String(v).trim());

/** The shop's row (snake_case, as shopForInvoice keeps it) with the invoice's own name and VAT number. */
export function sellerParty(shop: Record<string, any>, name: string, vatNumber: string): InvoiceSeller {
  const address = nationalAddressFrom(shop.national_address, { address: shop.address, city: shop.city, postalCode: shop.postal_code });
  const iban = isValidSaudiIban(shop.iban) ? groupedIban(shop.iban) : '';
  return {
    name: text(name),
    vatNumber: text(vatNumber),
    crNumber: text(shop.commercialRegister ?? shop.commercial_register),
    address: formatNationalAddress(address),
    headerLine: shortAddressLine(address),
    phone: text(shop.phone),
    logoUrl: shop.logoUrl || shop.logo_url || undefined,
    iban,
    bankName: iban ? text(shop.bank_name ?? shop.bankName) : '',
  };
}

/** The buyer, from the invoice: the company, its VAT number, and the CR and address kept with it. */
export function buyerParty(invoice: { b2bCompanyName?: string; customerName?: string; b2bTRN?: string; b2bCr?: string; b2bAddress?: NationalAddress | null }): InvoiceParty {
  return {
    name: text(invoice.b2bCompanyName) || text(invoice.customerName),
    vatNumber: text(invoice.b2bTRN),
    crNumber: text(invoice.b2bCr),
    address: formatNationalAddress(invoice.b2bAddress),
  };
}

const NO_FABRIC = new Set(['', 'custom', 'customer', 'own', 'none']);

/**
 * A line's description: the piece and its fabric (phase 2 item 5), e.g.
 * «ثوب رجالي تفصيل، قماش ياباني». A tailored line without a garment name reads
 * «تفصيل ثوب» (orders.custom_thobe), never «صنف مخصص».
 */
export function lineDescription(item: { type?: string; garmentType?: string; name?: string; fabric?: string }, t: (k: string) => string): string {
  const base = item.type === 'custom'
    ? text(item.garmentType) || text(item.name) || t('orders.custom_thobe')
    : text(item.name) || t('orders.ready_made');
  const fabric = text(item.fabric);
  if (item.type !== 'custom' || NO_FABRIC.has(fabric.toLowerCase())) return base;
  return `${base}، ${fabric.startsWith('قماش') ? fabric : `قماش ${fabric}`}`;
}
