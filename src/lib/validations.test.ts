import { describe, it, expect } from 'vitest';
import { customerSchema, onboardingSchema } from './validations';

describe('customerSchema measurements', () => {
  const baseCustomer = {
    name: 'Test Customer',
    phone: '0501234567',
  };

  it('preserves handWidth, midSleeveWidth, cuffLength and bottomWidth through parsing', () => {
    const result = customerSchema.parse({
      ...baseCustomer,
      measurements: {
        length: 100,
        shoulder: 40,
        chest: 50,
        sleeve: 60,
        neck: 38,
        handWidth: 20,
        midSleeveWidth: 15,
        cuffLength: 10,
        bottomWidth: 55,
      },
    });

    expect(result.measurements?.handWidth).toBe(20);
    expect(result.measurements?.midSleeveWidth).toBe(15);
    expect(result.measurements?.cuffLength).toBe(10);
    expect(result.measurements?.bottomWidth).toBe(55);
  });

  it('still allows measurements to be omitted entirely', () => {
    const result = customerSchema.parse({ ...baseCustomer });
    expect(result.measurements).toBeUndefined();
  });

  // seen-cto-code-review-2026-11-13.md CM-01: VisualMeasurements.tsx
  // writes these four keys, but zod silently stripped them (unknown
  // keys) on every staff save -- so a cutting-type/collar-padding/
  // closure choice the tailor made in the staff modal never reached the
  // database, and any public-form submission that HAD set them was
  // erased by the next staff edit's full-object UPDATE.
  it('preserves cuttingType, collarPadding, closureType and closureVisibility through parsing', () => {
    const result = customerSchema.parse({
      ...baseCustomer,
      measurements: {
        cuttingType: 'kuwaiti',
        collarPadding: 'soft',
        closureType: 'zipper',
        closureVisibility: 'hidden',
      },
    });

    expect(result.measurements?.cuttingType).toBe('kuwaiti');
    expect(result.measurements?.collarPadding).toBe('soft');
    expect(result.measurements?.closureType).toBe('zipper');
    expect(result.measurements?.closureVisibility).toBe('hidden');
  });

  it('rejects an invalid collarPadding/closureType/closureVisibility value', () => {
    expect(customerSchema.safeParse({
      ...baseCustomer,
      measurements: { collarPadding: 'medium' },
    }).success).toBe(false);

    expect(customerSchema.safeParse({
      ...baseCustomer,
      measurements: { closureType: 'velcro' },
    }).success).toBe(false);

    expect(customerSchema.safeParse({
      ...baseCustomer,
      measurements: { closureVisibility: 'partial' },
    }).success).toBe(false);
  });
});

describe('customerSchema nullable optional fields', () => {
  // Reproduced live on staging: every real customer there has email (and
  // commonly companyName/trn/notes) stored as SQL NULL, which Supabase
  // returns to the client as JS `null`, not `undefined`. `.optional()`
  // only accepts `undefined` -- `null` fails as "invalid_type", silently
  // (the generic "enter name and phone correctly" message fires for ANY
  // validation error, so this looked like a phone/name problem when it
  // was actually email failing on 100% of real edits).
  const baseCustomer = {
    name: 'Test Customer',
    phone: '0501234567',
  };

  it('accepts a null email, matching what Supabase returns for a NULL column', () => {
    const result = customerSchema.safeParse({ ...baseCustomer, email: null });
    expect(result.success).toBe(true);
  });

  it('accepts a null companyName', () => {
    const result = customerSchema.safeParse({ ...baseCustomer, companyName: null });
    expect(result.success).toBe(true);
  });

  it('accepts a null trn', () => {
    const result = customerSchema.safeParse({ ...baseCustomer, trn: null });
    expect(result.success).toBe(true);
  });

  it('accepts a null notes', () => {
    const result = customerSchema.safeParse({ ...baseCustomer, notes: null });
    expect(result.success).toBe(true);
  });

  it('still rejects a genuinely malformed email', () => {
    const result = customerSchema.safeParse({ ...baseCustomer, email: 'not-an-email' });
    expect(result.success).toBe(false);
  });
});

// Found by golden path 5 (seen-merchant-trial-test-2026-11-26.md): the form
// showed "Saudi cutting" chosen, and the order saved no cutting type -- the
// line schema did not list cuttingType or shoulderStyle, so zod dropped them.
import { orderSchema as orderSchemaForStyles } from './validations';
it('an order line keeps every style the form offers', () => {
  const parsed = orderSchemaForStyles.parse({
    customerId: 'c1', deliveryDate: '2026-12-01', paidAmount: 0, paymentMethod: 'cash', status: 'measurements_taken',
    items: [{ garmentType: 'ثوب', fabric: 'قطن', quantity: 1, price: 250,
      cuttingType: 'saudi', shoulderStyle: 'padded', collarPadding: 'hard', pocketType: 'visible', collarType: 'classic',
      cuffType: 'square', chestStyle: 'plain', closureType: 'buttons', closureVisibility: 'hidden' }],
  });
  expect(parsed.items[0]).toMatchObject({ cuttingType: 'saudi', shoulderStyle: 'padded', collarPadding: 'hard', pocketType: 'visible' });
});

// seen-measurement-templates-task.md, phase 1: the shop's own and library
// measurements live in measurements.custom; a save from any screen keeps them.
describe('customerSchema measurements: a shop template\'s values', () => {
  const base = { name: 'Test Customer', phone: '0501234567' };
  it('keeps measurements.custom (library and own keys)', () => {
    const r = customerSchema.parse({ ...base, measurements: { length: 140, custom: { armhole: 24.5, c_tk1abc: 5 } } });
    expect(r.measurements?.custom).toEqual({ armhole: 24.5, c_tk1abc: 5 });
  });
  it('refuses a custom key that is neither (it would never show anywhere)', () => {
    expect(customerSchema.safeParse({ ...base, measurements: { custom: { 'chest x': 1 } } }).success).toBe(false);
  });
  it('refuses a value outside 0-300 cm', () => {
    expect(customerSchema.safeParse({ ...base, measurements: { custom: { armhole: 900 } } }).success).toBe(false);
  });
});

// seen-measurement-templates-task.md, phase 5: «طقطق» and the four new style groups.
describe('the new tailoring options', () => {
  const base = { name: 'Test Customer', phone: '0501234567' };
  it('a customer keeps snaps and the new groups', () => {
    const r = customerSchema.parse({ ...base, measurements: { closureType: 'snaps', collarTip: 'round', pocketShape: 'flap', cuffStyle: 'cufflink', jabzorShape: 'c_ab12cd' } });
    expect(r.measurements).toMatchObject({ closureType: 'snaps', collarTip: 'round', pocketShape: 'flap', cuffStyle: 'cufflink', jabzorShape: 'c_ab12cd' });
  });
  it('an order line keeps snaps and the new groups', () => {
    const parsed = orderSchemaForStyles.parse({
      customerId: 'c1', deliveryDate: '2026-12-01', paidAmount: 0, paymentMethod: 'cash', status: 'measurements_taken',
      items: [{ garmentType: 'ثوب', fabric: 'قطن', quantity: 1, price: 250, closureType: 'snaps', collarTip: 'angled', cuffStyle: 'button' }],
    });
    expect(parsed.items[0]).toMatchObject({ closureType: 'snaps', collarTip: 'angled', cuffStyle: 'button' });
  });
});

// Golden path 5 (seen-splash-pickers-style-groups-google-signup-task.md, phase 6):
// the order form showed the tailor chosen, and the order saved without one --
// the order schema did not list assignedTailorId, so zod dropped it.
it('an order keeps its assigned tailor; none chosen stays empty', () => {
  const base = {
    customerId: 'c1', deliveryDate: '2026-12-01', paidAmount: 0, paymentMethod: 'cash', status: 'measurements_taken',
    items: [{ garmentType: 'thobe', fabric: 'cotton', quantity: 1, price: 250 }],
  };
  expect(orderSchemaForStyles.parse({ ...base, assignedTailorId: 't1' }).assignedTailorId).toBe('t1');
  expect(orderSchemaForStyles.parse({ ...base, assignedTailorId: '' }).assignedTailorId).toBe('');
  expect(orderSchemaForStyles.safeParse(base).success).toBe(true);
});

// seen-live-audit-round2-2026-12-02-task.md, M9: «2345670501» was saved as a supplier's phone.
import { supplierSchema } from './validations';
describe("a supplier's phone", () => {
  const base = { name: 'مورد', contactPerson: 'أحمد', category: 'fabric' as const };
  const ok = (phone: string) => supplierSchema.safeParse({ ...base, phone }).success;
  it('a Saudi mobile or landline, local or international form', () => {
    expect(ok('0501234567')).toBe(true);
    expect(ok('+966501234567')).toBe(true);
    expect(ok('0112345678')).toBe(true);
  });
  it('a foreign supplier with its country code', () => {
    expect(ok('+8613800138000')).toBe(true);
    expect(ok('+971501234567')).toBe(true);
  });
  it('a bare number that is neither', () => {
    expect(ok('2345670501')).toBe(false);
    expect(ok('0501')).toBe(false);
  });
});

// seen-b2b-tax-invoice-official-task.md Q5: one rule for a VAT number everywhere, the one its message says.
describe('onboardingSchema VAT number', () => {
  const vat = (taxNumber: string) => onboardingSchema.shape.taxNumber.safeParse(taxNumber).success;
  it('15 digits starting and ending with 3, or empty', () => {
    expect(vat('310000000000013')).toBe(true);
    expect(vat('')).toBe(true);
  });
  it('15 digits that do not start and end with 3', () => {
    expect(vat('123456789012345')).toBe(false);
    expect(vat('310000000000012')).toBe(false);
  });
});
