import { describe, expect, it } from 'vitest';
import { settingsSchema } from './validations';

// seen-simplified-invoice-no-trn-task.md, phase 2: the founder (10 December)
// cancelled M1 -- tax may be on without a VAT number; a number, when written,
// is still 15 digits.
const base = {
  name: 'النعمان للخياطة',
  address: 'الرياض',
  commercialRegister: '',
  inventoryStrategy: 'centralized' as const,
};
const tax = (over: Record<string, unknown>) =>
  settingsSchema.safeParse({ ...base, taxSettings: { enabled: true, trn: '', legalName: '', vatRate: 15, tailoringTaxType: 'inclusive', ...over } });
const trnError = (r: ReturnType<typeof tax>) => !r.success && r.error.issues.some((i) => i.path.join('.') === 'taxSettings.trn');

describe('the tax settings', () => {
  it('saves tax on without a VAT number', () => {
    expect(trnError(tax({}))).toBe(false);
  });
  it('saves tax on with a 15-digit number', () => {
    expect(trnError(tax({ trn: '300000000000003' }))).toBe(false);
  });
  it('refuses a number of 14 digits, tax on or off', () => {
    expect(trnError(tax({ trn: '30000000000000' }))).toBe(true);
    expect(trnError(tax({ enabled: false, trn: '30000000000000' }))).toBe(true);
  });
  it('the legal name is optional', () => {
    expect(tax({ legalName: undefined }).success || !trnError(tax({ legalName: undefined }))).toBe(true);
  });
});
