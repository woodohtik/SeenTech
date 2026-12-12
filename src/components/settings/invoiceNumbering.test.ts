import { describe, expect, it } from 'vitest';
import { startProblem, type InvoiceNumbering } from './invoiceNumbering';

// seen-quickstart-settings-invoice-numbers-task.md, phase 3: «ابدأ الترقيم من» says what is wrong before
// saving, the same rule as set_invoice_number_start (the server checks again).
const info: InvoiceNumbering = { last_issued: 144, reserved_to: null, next: 145, min_allowed: 145, can_change: true };

describe('startProblem', () => {
  it('a number past the last invoice is fine', () => {
    expect(startProblem('1000', info)).toBeNull();
    expect(startProblem('145', info)).toBeNull();
  });
  it('at or below the last invoice', () => {
    expect(startProblem('5', info)).toEqual({ kind: 'below', last: 144 });
    expect(startProblem('144', info)).toEqual({ kind: 'below', last: 144 });
  });
  it('inside the numbers reserved for a device selling offline', () => {
    expect(startProblem('150', { ...info, reserved_to: 164, min_allowed: 165 })).toEqual({ kind: 'reserved', to: 164 });
  });
  it('empty, not digits, zero or past 999999999', () => {
    expect(startProblem('', info)).toEqual({ kind: 'empty' });
    expect(startProblem('12a', info)).toEqual({ kind: 'digits' });
    expect(startProblem('0', { ...info, last_issued: null, min_allowed: 1 })).toEqual({ kind: 'range' });
    expect(startProblem('1000000000', info)).toEqual({ kind: 'range' });
  });
  it('a new shop with no invoice may start at 1', () => {
    expect(startProblem('1', { last_issued: null, reserved_to: null, next: 1, min_allowed: 1, can_change: true })).toBeNull();
  });
});
