/**
 * seen-customer-page-style-prefs-home-tab-task.md, phase 1: «إضافة عميل» and
 * «تعديل بيانات العميل» are one page (/customers/new, /customers/:id/edit)
 * with one form. Its data, moved as it was from Customers.tsx: a customer
 * from its row, what the form starts with, and what a save writes. The one
 * change: the tailoring preferences are the form's again (phase 2).
 */
import { formatSaudiPhone } from '../../utils/phoneUtils';
import { NEW_CUSTOMER_STYLE } from '../../utils/newCustomerDefaults';
import { withStylePrefsFromForm } from '../../utils/customerStylePrefs';
import type { Customer } from '../../types';
import { cleanNationalAddress, nationalAddressFrom } from '../../shared/nationalAddress';

export function customerFormPath(id?: string): string {
  return id ? `/customers/${id}/edit` : '/customers/new';
}

/** A customers row as the app reads it (the list, and the edit page opened by its link). */
export function customerFromRow(c: any): Customer {
  return {
    ...c,
    isTest: c.is_test,
    isB2B: !!c.company_name,
    priceLevel: c.price_level === 'wholesale' ? 'wholesale' : 'retail',
    creditLimit: c.credit_limit == null ? '' : Number(c.credit_limit),
    contactName: c.contact_name || '',
    contactPhone: c.contact_phone || '',
    deliveryAddresses: c.delivery_addresses || [],
    paymentDepositPercent: c.payment_deposit_percent ? Number(c.payment_deposit_percent) : '',
    paymentDueDays: c.payment_due_days ? Number(c.payment_due_days) : '',
    companyName: c.company_name,
    trn: c.vat_number,
    crNumber: c.cr_number || '',
    nationalAddress: c.national_address || null,
    createdAt: c.created_at,
    tenantId: c.tenant_id,
    measurementsToken: c.measurements_token,
  } as unknown as Customer;
}

export const NEW_CUSTOMER_FORM_VALUES = {
  name: '',
  phone: '',
  email: '',
  companyName: '',
  trn: '',
  crNumber: '',
  nationalAddress: nationalAddressFrom(null),
  notes: '',
  isTest: false,
  isB2B: false,
  priceLevel: 'retail',
  creditLimit: '',
  contactName: '',
  contactPhone: '',
  deliveryAddresses: [],
  paymentDepositPercent: '',
  paymentDueDays: '',
  address: '',
  city: '',
  measurements: {
    length: 0,
    shoulder: 0,
    chest: 0,
    waist: 0,
    hips: 0,
    sleeve: 0,
    neck: 0,
    ...NEW_CUSTOMER_STYLE, // M11: no style chosen until someone presses one
  },
  styles: {
    neckShape: 'round',
    sleeveStyle: 'normal',
    pocketType: 'none',
  },
} as Record<string, any>;

/** The form of a customer being edited: the stored geography back at the top, as the fields read it. */
export function customerToFormValues(customer: Customer): Record<string, any> {
  const c = customer as any;
  return {
    ...customer,
    address: customer.styles?.address || '',
    city: customer.styles?.city || '',
    latitude: customer.styles?.latitude ? Number(customer.styles.latitude) : undefined,
    longitude: customer.styles?.longitude ? Number(customer.styles.longitude) : undefined,
    companyName: customer.companyName || '',
    trn: customer.trn || '',
    // seen-b2b-tax-invoice-official-task.md: the CR and the national address (the old address and city as a first draft).
    crNumber: c.crNumber || '',
    nationalAddress: nationalAddressFrom(c.nationalAddress, { address: customer.styles?.address, city: customer.styles?.city }),
    isTest: customer.isTest || false,
    priceLevel: (c.priceLevel === 'wholesale' ? 'wholesale' : 'retail') as 'retail' | 'wholesale',
    creditLimit: c.creditLimit ?? '',
    contactName: c.contactName ?? '',
    contactPhone: c.contactPhone ?? '',
    deliveryAddresses: c.deliveryAddresses ?? [],
    paymentDepositPercent: c.paymentDepositPercent ?? '',
    paymentDueDays: c.paymentDueDays ?? '',
  };
}

/** The customers row a save writes. */
export function customerSaveData(data: Record<string, any>, { tenantId, isNew }: { tenantId: string; isNew: boolean }): Record<string, any> {
  // The fields that are NOT columns of customers.
  const { address, city, latitude, longitude, companyName, trn, isTest, priceLevel, creditLimit, contactName, contactPhone,
    deliveryAddresses, paymentDepositPercent, paymentDueDays, crNumber, nationalAddress } = data;

  const now = new Date().toISOString();
  const customerData: Record<string, any> = {
    name: data.name,
    phone: formatSaudiPhone(data.phone),
    email: data.email || null,
    notes: data.notes || null,
    // The page shows the tailoring preferences: the ones it holds are saved, an empty one is not.
    measurements: withStylePrefsFromForm(data.measurements),
    // The geography inside styles, so no column was needed.
    styles: { ...(data.styles || {}), address, city, latitude, longitude },
    company_name: companyName ? companyName : null,
    vat_number: trn ? trn : null,
    tenant_id: tenantId,
    updated_at: now,
    is_test: !!isTest,
    // A fabric store's price level and credit limit (seen-open-verticals-task.md, wave 1).
    price_level: priceLevel === 'wholesale' ? 'wholesale' : 'retail',
    credit_limit: Number(creditLimit) > 0 ? Number(creditLimit) : null,
    contact_name: (contactName || '').trim() || null,
    contact_phone: (contactPhone || '').trim() || null,
    delivery_addresses: ((deliveryAddresses || []) as string[]).map((a) => a.trim()).filter(Boolean).slice(0, 5),
    payment_deposit_percent: Number(paymentDepositPercent) > 0 ? Number(paymentDepositPercent) : 0,
    payment_due_days: Number(paymentDueDays) > 0 ? Math.floor(Number(paymentDueDays)) : 0,
  };
  // A business customer's CR and national address (seen-b2b-tax-invoice-official-task.md); another customer's stay as they are.
  if (companyName || trn) {
    customerData.cr_number = String(crNumber || '').trim() || null;
    const address = cleanNationalAddress(nationalAddress || {});
    customerData.national_address = Object.entries(address).some(([k, v]) => k !== 'country' && v) ? address : null;
  }
  if (isNew) customerData.created_at = now;
  return customerData;
}
