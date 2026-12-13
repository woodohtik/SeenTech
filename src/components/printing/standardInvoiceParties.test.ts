import { describe, expect, it } from 'vitest';
import { buyerParty, lineDescription, sellerParty } from './standardInvoiceParties';

// seen-b2b-tax-invoice-official-task.md, phase 2: the two boxes, from real data only.
const shop = {
  name: 'noman Store', phone: '+966567327309', commercial_register: '7750581818', logo_url: 'https://x/logo.png',
  national_address: { building_number: '2468', street: 'طريق الإمام سعود', district: 'الرمال', city: 'الرياض', postal_code: '13256', additional_number: '7788', country: 'SA' },
  iban: 'SA0380000000608010167519', bank_name: 'مصرف الراجحي',
};

describe('the seller box', () => {
  it('reads the shop: name, VAT, CR, the full address, the header line and the bank', () => {
    expect(sellerParty(shop, 'noman Store', '300000000000003')).toEqual({
      name: 'noman Store', vatNumber: '300000000000003', crNumber: '7750581818',
      address: 'مبنى 2468، طريق الإمام سعود، حي الرمال، الرياض 13256، رقم إضافي 7788، السعودية',
      headerLine: 'الرياض، حي الرمال، 13256', phone: '+966567327309', logoUrl: 'https://x/logo.png',
      iban: 'SA03 8000 0000 6080 1016 7519', bankName: 'مصرف الراجحي',
    });
  });
  it('invents nothing for a shop with no address, CR or bank', () => {
    const s = sellerParty({ name: 'محل' }, 'محل', '');
    expect([s.address, s.headerLine, s.crNumber, s.iban, s.bankName, s.vatNumber]).toEqual(['', '', '', '', '', '']);
  });
  it('reads the old address fields while the national address is empty', () => {
    expect(sellerParty({ address: 'شارع التحلية', city: 'جدة', postal_code: '23411' }, 'x', '').address).toBe('شارع التحلية، جدة 23411، السعودية');
  });
  it('prints no bank line for an IBAN that is not valid', () => {
    expect(sellerParty({ ...shop, iban: 'SA12' }, 'x', '').iban).toBe('');
  });
});

describe('the buyer box', () => {
  it('the company, its VAT number, CR and address kept with the invoice', () => {
    expect(buyerParty({
      b2bCompanyName: 'مؤسسة سلطان السهلي', customerName: 'سلطان', b2bTRN: '302643542762553', b2bCr: '1010101010',
      b2bAddress: { building_number: '3311', street: 'شارع العليا', district: 'الورود', city: 'الرياض', postal_code: '12252', additional_number: '6655' },
    })).toEqual({
      name: 'مؤسسة سلطان السهلي', vatNumber: '302643542762553', crNumber: '1010101010',
      address: 'مبنى 3311، شارع العليا، حي الورود، الرياض 12252، رقم إضافي 6655، السعودية',
    });
  });
  it('no «Guest Client», no address made up', () => {
    expect(buyerParty({ customerName: 'سلطان' })).toEqual({ name: 'سلطان', vatNumber: '', crNumber: '', address: '' });
  });
});

describe('a line description', () => {
  const t = (k: string) => ({ 'orders.custom_thobe': 'تفصيل ثوب', 'orders.ready_made': 'جاهز' } as Record<string, string>)[k] ?? k;
  it('the piece and its fabric', () => {
    expect(lineDescription({ type: 'custom', garmentType: 'ثوب رجالي تفصيل', fabric: 'ياباني' }, t)).toBe('ثوب رجالي تفصيل، قماش ياباني');
    expect(lineDescription({ type: 'custom', garmentType: 'ثوب', fabric: 'قماش كوري' }, t)).toBe('ثوب، قماش كوري');
  });
  it("a tailored line with no garment reads «تفصيل ثوب», and the customer's own fabric adds nothing", () => {
    expect(lineDescription({ type: 'custom', fabric: 'custom' }, t)).toBe('تفصيل ثوب');
  });
  it('a product keeps its name', () => {
    expect(lineDescription({ type: 'ready_made', name: 'شماغ' }, t)).toBe('شماغ');
  });
});
