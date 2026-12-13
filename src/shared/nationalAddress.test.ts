import { describe, expect, it } from 'vitest';
import { formatNationalAddress, isNationalAddressComplete, nationalAddressFrom, shortAddressLine } from './nationalAddress';

// seen-b2b-tax-invoice-official-task.md, phase 1 (the fields) and phase 2 (the invoice's lines).
const full = { building_number: '2468', street: 'طريق الإمام سعود', district: 'الرمال', city: 'الرياض', postal_code: '13256', additional_number: '7788', country: 'SA' };

describe('a national address', () => {
  it('is complete with building, street, district, city and postal code', () => {
    expect(isNationalAddressComplete(full)).toBe(true);
    expect(isNationalAddressComplete({ ...full, additional_number: '' })).toBe(true);
  });
  it('is not complete with any of the five missing or blank', () => {
    for (const key of ['building_number', 'street', 'district', 'city', 'postal_code'] as const) {
      expect(isNationalAddressComplete({ ...full, [key]: '  ' })).toBe(false);
    }
    expect(isNationalAddressComplete(null)).toBe(false);
    expect(isNationalAddressComplete(undefined)).toBe(false);
  });

  it('prints in full in one line, as the mockup', () => {
    expect(formatNationalAddress(full)).toBe('مبنى 2468، طريق الإمام سعود، حي الرمال، الرياض 13256، رقم إضافي 7788، السعودية');
  });
  it('does not print «حي» twice, nor a part left empty', () => {
    expect(formatNationalAddress({ ...full, district: 'حي الورود', additional_number: '' })).toBe('مبنى 2468، طريق الإمام سعود، حي الورود، الرياض 13256، السعودية');
    expect(formatNationalAddress({ city: 'جدة' })).toBe('جدة، السعودية');
    expect(formatNationalAddress(null)).toBe('');
  });
  it('the header line: city, district, postal code', () => {
    expect(shortAddressLine(full)).toBe('الرياض، حي الرمال، 13256');
    expect(shortAddressLine({ city: 'الرياض' })).toBe('الرياض');
  });

  it('starts from the old fields when it is empty, and never invents a country line alone', () => {
    expect(nationalAddressFrom(null, { address: 'شارع التحلية', city: 'جدة', postalCode: '23411' }))
      .toEqual({ building_number: '', street: 'شارع التحلية', district: '', city: 'جدة', postal_code: '23411', additional_number: '', country: 'SA' });
    expect(nationalAddressFrom({ city: 'الرياض', street: 'العليا' }, { address: 'قديم', city: 'جدة' }).city).toBe('الرياض');
  });
});
