import { describe, expect, test } from 'vitest';
import { documentKind, isTaxKind } from './documentKind';

// seen-simplified-invoice-no-trn-task.md, phase 3: the rules, in their order.
describe('documentKind', () => {
  const taxed = { taxEnabled: true, vatAmount: 15, vatNumber: '300000000000003' };
  test('1. provisional before anything', () => {
    expect(documentKind({ ...taxed, provisional: true, asReceipt: true })).toBe('provisional');
  });
  test('2. «طباعة إيصال» prints a receipt, even for a taxed sale', () => {
    expect(documentKind({ ...taxed, asReceipt: true })).toBe('receipt');
  });
  test('3. tax turned off by the owner, no tax on the sale: a receipt (Q3)', () => {
    expect(documentKind({ taxEnabled: false, vatAmount: 0, vatNumber: '' })).toBe('receipt');
    expect(documentKind({ taxEnabled: false, vatAmount: 0, vatNumber: '300000000000003' })).toBe('receipt');
  });
  test('tax off now but the sale carried tax: still its tax invoice', () => {
    expect(documentKind({ taxEnabled: false, vatAmount: 15, vatNumber: '300000000000003' })).toBe('tax');
    expect(documentKind({ taxEnabled: false, vatAmount: 15, vatNumber: null })).toBe('tax_no_trn');
  });
  test('4. a VAT number: the simplified tax invoice', () => {
    expect(documentKind(taxed)).toBe('tax');
  });
  test('5. tax on, no number: the same invoice, the number empty', () => {
    expect(documentKind({ taxEnabled: true, vatAmount: 15, vatNumber: '' })).toBe('tax_no_trn');
    expect(documentKind({ taxEnabled: true, vatAmount: 15, vatNumber: '   ' })).toBe('tax_no_trn');
    expect(documentKind({ taxEnabled: true, vatAmount: 0, vatNumber: undefined })).toBe('tax_no_trn');
  });
  test('isTaxKind', () => {
    expect(['provisional', 'receipt', 'tax', 'tax_no_trn'].map((k) => isTaxKind(k as any))).toEqual([false, false, true, true]);
  });
});
