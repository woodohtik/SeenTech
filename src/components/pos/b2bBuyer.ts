/**
 * seen-b2b-tax-invoice-official-task.md, Q2 and Q5: the business buyer at the till
 * (its name, VAT number, CR and national address) and what stops a tax invoice
 * for a business before the sale is sent. The server checks the same
 * (app_check_b2b_invoice); this only asks first, in a window.
 */
import { isNationalAddressComplete, nationalAddressFrom, type NationalAddressForm } from '../../shared/nationalAddress';
import { isValidSaudiVat } from '../../shared/vat';

export interface B2BData {
  companyName: string;
  trn: string;
  crNumber?: string;
  address?: NationalAddressForm;
}

export const EMPTY_B2B: B2BData = { companyName: '', trn: '' };

export type B2BProblem = 'seller_vat' | 'buyer_name' | 'buyer_vat' | 'buyer_address';

export function b2bSaleProblem(sellerTrn: string | null | undefined, buyer: B2BData): B2BProblem | null {
  if (!isValidSaudiVat(sellerTrn)) return 'seller_vat';
  if (!buyer.companyName.trim()) return 'buyer_name';
  if (!isValidSaudiVat(buyer.trn)) return 'buyer_vat';
  if (!isNationalAddressComplete(buyer.address)) return 'buyer_address';
  return null;
}

/** The buyer from a customer as the app or the row names it (POS keeps the row's names). */
export function b2bDataFromCustomer(c: Record<string, any> | null | undefined): B2BData {
  return {
    companyName: c?.companyName || c?.company_name || '',
    trn: c?.trn || c?.vat_number || '',
    crNumber: c?.crNumber || c?.cr_number || '',
    address: nationalAddressFrom(c?.nationalAddress || c?.national_address, { address: c?.styles?.address, city: c?.styles?.city }),
  };
}

/** Who the sale is to: for a business invoice the company itself (its tax invoice names the buyer), else the customer or a walk-in. */
export function saleBuyerName(customerName: string | null | undefined, isB2B: boolean, companyName: string | null | undefined): string {
  const company = (companyName ?? '').trim();
  if (isB2B && company) return company;
  return (customerName ?? '').trim() || 'عميل نقدي';
}
