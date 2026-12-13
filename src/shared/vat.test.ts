import { describe, expect, it } from 'vitest';
import { isValidSaudiIban, isValidSaudiVat } from './vat';

// seen-b2b-tax-invoice-official-task.md, phase 1 item 2 and phase 4 item 2.
describe('a Saudi VAT number', () => {
  it('15 digits starting and ending with 3 is valid', () => {
    expect(isValidSaudiVat('302643542762553')).toBe(true);
    expect(isValidSaudiVat(' 300000000000003 ')).toBe(true);
  });
  it('14 digits (INV-144) is not', () => {
    expect(isValidSaudiVat('15484665644541')).toBe(false);
  });
  it('not ending with 3 is not', () => {
    expect(isValidSaudiVat('300000000000004')).toBe(false);
  });
  it('not starting with 3 is not', () => {
    expect(isValidSaudiVat('100000000000003')).toBe(false);
  });
  it('empty, letters and nothing are not', () => {
    expect(isValidSaudiVat('')).toBe(false);
    expect(isValidSaudiVat(null)).toBe(false);
    expect(isValidSaudiVat(undefined)).toBe(false);
    expect(isValidSaudiVat('3000000000000a3')).toBe(false);
  });
});

describe('a Saudi IBAN', () => {
  it('SA and 22 digits, spaces allowed', () => {
    expect(isValidSaudiIban('SA0380000000608010167519')).toBe(true);
    expect(isValidSaudiIban('sa03 8000 0000 6080 1016 7519')).toBe(true);
  });
  it('too short, another country or letters is not', () => {
    expect(isValidSaudiIban('SA038000000060801016751')).toBe(false);
    expect(isValidSaudiIban('AE070331234567890123456')).toBe(false);
    expect(isValidSaudiIban('SA03800000006080101675X9')).toBe(false);
    expect(isValidSaudiIban('')).toBe(false);
  });
});
