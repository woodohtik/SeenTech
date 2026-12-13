/**
 * seen-b2b-tax-invoice-official-task.md, phase 1: the Saudi national address,
 * for the shop (tenants.national_address) and a business customer
 * (customers.national_address). The same five parts are required on the
 * server (app_national_address_complete) before a tax invoice for a business.
 */
export interface NationalAddress {
  building_number?: string | null;
  street?: string | null;
  district?: string | null;
  city?: string | null;
  postal_code?: string | null;
  additional_number?: string | null;
  /** ISO code; 'SA' when left out. */
  country?: string | null;
}

export type NationalAddressForm = { [K in keyof NationalAddress]-?: string };

export const NATIONAL_ADDRESS_REQUIRED = ['building_number', 'street', 'district', 'city', 'postal_code'] as const;

const filled = (v: string | null | undefined) => (v ?? '').trim();

export function isNationalAddressComplete(a: NationalAddress | null | undefined): boolean {
  return !!a && NATIONAL_ADDRESS_REQUIRED.every((k) => filled(a[k]) !== '');
}

/** The parts the form must still ask for. */
export function missingAddressParts(a: NationalAddress | null | undefined): (typeof NATIONAL_ADDRESS_REQUIRED)[number][] {
  return NATIONAL_ADDRESS_REQUIRED.filter((k) => filled(a?.[k]) === '');
}

const districtText = (d: string) => (d.startsWith('حي') ? d : `حي ${d}`);
const countryText = (c: string) => (c === '' || c.toUpperCase() === 'SA' ? 'السعودية' : c);

/** «مبنى 2468، طريق الإمام سعود، حي الرمال، الرياض 13256، رقم إضافي 7788، السعودية». An empty part is left out. */
export function formatNationalAddress(a: NationalAddress | null | undefined): string {
  if (!a) return '';
  const building = filled(a.building_number);
  const street = filled(a.street);
  const district = filled(a.district);
  const cityLine = [filled(a.city), filled(a.postal_code)].filter(Boolean).join(' ');
  const extra = filled(a.additional_number);
  const parts = [building && `مبنى ${building}`, street, district && districtText(district), cityLine, extra && `رقم إضافي ${extra}`].filter(Boolean);
  if (parts.length === 0) return '';
  return [...parts, countryText(filled(a.country))].join('، ');
}

/** The invoice header's short line: city, district, postal code. */
export function shortAddressLine(a: NationalAddress | null | undefined): string {
  if (!a) return '';
  const district = filled(a.district);
  return [filled(a.city), district && districtText(district), filled(a.postal_code)].filter(Boolean).join('، ');
}

/**
 * The form's starting value: the saved national address, or (while it is
 * empty) the old fields read as a first draft. Nothing is written back
 * until it is saved.
 */
export function nationalAddressFrom(
  saved: NationalAddress | null | undefined,
  old: { address?: string | null; city?: string | null; postalCode?: string | null } = {},
): NationalAddressForm {
  const hasSaved = !!saved && Object.entries(saved).some(([k, v]) => k !== 'country' && filled(v as string) !== '');
  const s = hasSaved ? saved! : {};
  return {
    building_number: filled(s.building_number),
    street: hasSaved ? filled(s.street) : filled(old.address),
    district: filled(s.district),
    city: hasSaved ? filled(s.city) : filled(old.city),
    postal_code: hasSaved ? filled(s.postal_code) : filled(old.postalCode),
    additional_number: filled(s.additional_number),
    country: filled(s.country) || 'SA',
  };
}

/** What is saved: trimmed, with the empty parts left as empty text. */
export function cleanNationalAddress(a: NationalAddress): NationalAddressForm {
  return nationalAddressFrom({ ...a, country: a.country || 'SA' }, {});
}
