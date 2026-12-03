/**
 * A customer's phone (founder decision, 3 Dec 2026, option 2): a new or
 * changed number follows the supplier's rule -- a Saudi number (05 / 01 /
 * +966) or a foreign one with its country code. A saved number the staff
 * did not touch still passes, so an unrelated edit is never blocked.
 */
import { describe, expect, it } from 'vitest';
import { customerSchema, customerSchemaFor } from './validations';
import { parseCustomerImportRows } from '../utils/customerImport';

const base = { name: 'عميل تجربة' };

describe('a new customer phone', () => {
  it('refuses a bare number that is neither Saudi nor international', () => {
    expect(customerSchema.safeParse({ ...base, phone: '2345670501' }).success).toBe(false);
  });

  it('accepts a Saudi mobile, a Saudi landline and a foreign number with its code', () => {
    for (const phone of ['0501234567', '+966501234567', '0112345678', '+971501234567']) {
      expect(customerSchema.safeParse({ ...base, phone }).success, phone).toBe(true);
    }
  });
});

describe('editing a saved customer', () => {
  it('keeps an old saved number that the staff did not change', () => {
    const r = customerSchemaFor('2345670501').safeParse({ ...base, phone: '2345670501', notes: 'تعديل' });
    expect(r.success).toBe(true);
  });

  it('applies the rule once the number is changed', () => {
    expect(customerSchemaFor('2345670501').safeParse({ ...base, phone: '2345670502' }).success).toBe(false);
    expect(customerSchemaFor('2345670501').safeParse({ ...base, phone: '0501234567' }).success).toBe(true);
  });

  it('treats the same number written another way as unchanged', () => {
    expect(customerSchemaFor('+966501234567').safeParse({ ...base, phone: '050 123 4567' }).success).toBe(true);
  });
});

describe('importing customers', () => {
  it('flags a bare number as invalid', () => {
    const rows = parseCustomerImportRows([['name', 'phone'], ['عميل', '2345670501']], { name: 0, phone: 1 }, new Set(), { invalid: 'x', duplicateExisting: 'y', duplicateInFile: 'z' });
    expect(rows[0].status).toBe('invalid');
  });
});
