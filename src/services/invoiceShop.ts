import { supabase } from '../lib/supabase/client';
import { resolveTaxSettings } from '../utils/taxSettings';
import type { Tenant } from '../types';

/**
 * The shop as its invoices print it: name, logo, address, phone, commercial register and tax settings.
 * Moved as it was from fetchTaxInvoiceForOrder (taxInvoiceService.ts), which still uses it, so the «فاتورة»
 * of a shop with no tax (seen-order-sheet-untaxed-invoice-task.md, phase 4) reads the shop the same way.
 */
export function shopForInvoice(tenantData: any): Tenant {
  // One reading of the shop's tax settings (utils/taxSettings.ts).
  const resolvedTax = resolveTaxSettings(tenantData);
  return {
    ...tenantData,
    vatNumber: tenantData?.vat_number || resolvedTax.trn,
    taxSettings: resolvedTax,
    logoUrl: tenantData?.logo_url,
    commercialRegister: tenantData?.commercial_register,
    legalName: tenantData?.legal_name,
    createdAt: tenantData?.created_at,
    updatedAt: tenantData?.updated_at,
  } as Tenant;
}

/** The shop's row, read for an invoice; null when there is none. */
export async function fetchShopForInvoice(tenantId: string): Promise<Tenant | null> {
  const { data, error } = await supabase.from('tenants').select('*').eq('id', tenantId).maybeSingle();
  if (error) throw error;
  return data ? shopForInvoice(data) : null;
}
