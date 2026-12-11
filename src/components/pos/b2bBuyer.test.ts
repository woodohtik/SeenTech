import { describe, expect, it } from 'vitest';
import { b2bDataFromCustomer, b2bSaleProblem } from './b2bBuyer';

// seen-b2b-tax-invoice-official-task.md, Q2 and Q5: what stops a tax invoice for a business at the till.
const address = { building_number: '3311', street: 'العليا', district: 'الورود', city: 'الرياض', postal_code: '12252', additional_number: '', country: 'SA' };
const buyer = { companyName: 'مؤسسة سلطان السهلي', trn: '302643542762553', crNumber: '1010101010', address };

describe('a business sale', () => {
  it("goes ahead with the shop's valid VAT number and a complete buyer", () => {
    expect(b2bSaleProblem('300000000000003', buyer)).toBeNull();
  });
  it("Q5: the shop's own VAT number comes first", () => {
    expect(b2bSaleProblem('15484665644541', buyer)).toBe('seller_vat');
    expect(b2bSaleProblem('', buyer)).toBe('seller_vat');
  });
  it("Q2: then the buyer's name, VAT number and address", () => {
    expect(b2bSaleProblem('300000000000003', { ...buyer, companyName: ' ' })).toBe('buyer_name');
    expect(b2bSaleProblem('300000000000003', { ...buyer, trn: '30264354276255' })).toBe('buyer_vat');
    expect(b2bSaleProblem('300000000000003', { ...buyer, address: { ...address, district: '' } })).toBe('buyer_address');
    expect(b2bSaleProblem('300000000000003', { companyName: 'x', trn: '302643542762553' })).toBe('buyer_address');
  });
});

describe('the buyer from a customer', () => {
  it("reads the app's and the row's names alike", () => {
    expect(b2bDataFromCustomer({ company_name: 'مؤسسة', vat_number: '302643542762553', cr_number: '1010', national_address: address })).toEqual({
      companyName: 'مؤسسة', trn: '302643542762553', crNumber: '1010', address,
    });
    expect(b2bDataFromCustomer({ companyName: 'مؤسسة', trn: '3', styles: { address: 'شارع', city: 'جدة' } }).address).toMatchObject({ street: 'شارع', city: 'جدة' });
  });
  it('no customer: empty', () => {
    expect(b2bDataFromCustomer(null)).toEqual({ companyName: '', trn: '', crNumber: '', address: expect.objectContaining({ street: '', country: 'SA' }) });
  });
});
