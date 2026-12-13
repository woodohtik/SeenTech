import { describe, expect, it } from 'vitest';
import { STYLE_PREF_KEYS } from '../../utils/customerStylePrefs';
import { customerFormPath, customerSaveData, customerToFormValues, NEW_CUSTOMER_FORM_VALUES } from './customerFormData';
import ar from '../../i18n/locales/ar.json';
import en from '../../i18n/locales/en.json';
import ur from '../../i18n/locales/ur.json';

/**
 * seen-customer-page-style-prefs-home-tab-task.md: «إضافة عميل» and «تعديل
 * بيانات العميل» are one page with one form. These are its data: what the
 * form starts with, and what a save writes.
 */
const customer = {
  id: 'c1', name: 'عميل', phone: '0500000001', notes: null,
  measurements: { length: 150, neck: 40, collarType: 'mandarin', pocketType: 'visible' },
  styles: { address: 'حي', city: 'الرياض' },
  companyName: '', trn: '', isTest: false,
} as any;

describe('the customer page form', () => {
  it('the paths', () => {
    expect(customerFormPath()).toBe('/customers/new');
    expect(customerFormPath('c1')).toBe('/customers/c1/edit');
  });

  it('a new customer starts with no preference chosen', () => {
    for (const key of STYLE_PREF_KEYS) expect((NEW_CUSTOMER_FORM_VALUES.measurements as any)[key] ?? '', key).toBe('');
    const saved = customerSaveData({ ...NEW_CUSTOMER_FORM_VALUES, name: 'جديد', phone: '0500000002' }, { tenantId: 't1', isNew: true });
    for (const key of STYLE_PREF_KEYS) expect(saved.measurements, key).not.toHaveProperty(key);
    expect(saved.created_at).toBeTruthy();
  });

  it('phase 0: a customer whose last order left preferences, renamed, keeps them', () => {
    const values = customerToFormValues(customer);
    expect(values.measurements).toMatchObject({ collarType: 'mandarin', pocketType: 'visible' });
    expect(values.city).toBe('الرياض');
    const saved = customerSaveData({ ...values, name: 'اسم جديد' }, { tenantId: 't1', isNew: false });
    expect(saved.name).toBe('اسم جديد');
    expect(saved.measurements).toEqual({ length: 150, neck: 40, collarType: 'mandarin', pocketType: 'visible' });
    expect(saved).not.toHaveProperty('created_at');
    expect(saved.styles).toMatchObject({ city: 'الرياض' });
  });

  it('a preference changed or taken back on the page is what is saved', () => {
    const values = customerToFormValues(customer);
    const saved = customerSaveData({ ...values, measurements: { ...values.measurements, collarType: 'classic', pocketType: '', cuttingType: 'saudi' } }, { tenantId: 't1', isNew: false });
    expect(saved.measurements).toEqual({ length: 150, neck: 40, collarType: 'classic', cuttingType: 'saudi' });
  });

  it('its words in the three languages', () => {
    const keys = ['customers.form_subtitle', 'customers.customer_data', 'customers.not_found', 'customers.style_prefs.title', 'customers.style_prefs.hint',
      'customers.style_prefs.count', 'customers.style_prefs.none', 'customers.style_prefs.clear', 'customers.style_prefs.fold_side',
      'customers.style_prefs.open_side', 'customers.style_prefs.notes_written',
      'measurements.style_part.neck', 'measurements.style_part.chest', 'measurements.style_part.sleeve', 'measurements.style_part.closure', 'measurements.style_part.cutting'];
    const get = (d: any, k: string) => k.split('.').reduce((x, p) => x?.[p], d);
    for (const d of [ar, en, ur]) for (const k of keys) expect(typeof get(d, k) === 'string' && get(d, k).length > 0, k).toBe(true);
    expect(get(ar, 'customers.style_prefs.title')).toBe('تفضيلات التفصيل');
    expect(get(ar, 'customers.form_subtitle')).toBe('البيانات والمقاسات وتفضيلات التفصيل');
    expect(get(ar, 'measurements.style_part.closure')).toBe('الجبزور والإغلاق');
  });
});

// seen-b2b-tax-invoice-official-task.md, phase 1 item 4: a business customer's CR and national address.
describe('the CR and national address of a business customer', () => {
  const address = { building_number: '3311', street: 'العليا', district: 'الورود', city: 'الرياض', postal_code: '12252', additional_number: '', country: 'SA' };

  it('the old address and city start the national address; a saved one wins', () => {
    expect(customerToFormValues(customer).nationalAddress).toMatchObject({ street: 'حي', city: 'الرياض', country: 'SA' });
    expect(customerToFormValues({ ...customer, crNumber: '1010', nationalAddress: address }).nationalAddress).toMatchObject({ district: 'الورود' });
    expect(customerToFormValues({ ...customer, crNumber: '1010' }).crNumber).toBe('1010');
  });

  it('saved for a business customer', () => {
    const saved = customerSaveData({ ...customerToFormValues(customer), companyName: 'مؤسسة', trn: '302643542762553', crNumber: ' 1010101010 ', nationalAddress: address }, { tenantId: 't1', isNew: false });
    expect(saved.cr_number).toBe('1010101010');
    expect(saved.national_address).toMatchObject({ building_number: '3311', district: 'الورود', country: 'SA' });
  });

  it('a business customer with an empty address saves none; another customer leaves both as they are', () => {
    const empty = customerSaveData({ ...customerToFormValues(customer), companyName: 'مؤسسة', nationalAddress: { ...address, building_number: '', street: '', district: '', city: '', postal_code: '' } }, { tenantId: 't1', isNew: false });
    expect(empty.national_address).toBeNull();
    const person = customerSaveData({ ...customerToFormValues(customer), crNumber: '1010', nationalAddress: address }, { tenantId: 't1', isNew: false });
    expect(person).not.toHaveProperty('cr_number');
    expect(person).not.toHaveProperty('national_address');
  });
});
