import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// seen-live-audit-round5-2026-12-03-task.md, T1 and T3: after formatting, the
// quick-add phone read «966500000106+» (a right-to-left field), and the first
// tap on «تأكيد» right after typing it only formatted the number -- the
// field's onBlur replaced the form's own (react-hook-form's).
const fields = [
  ['src/components/orders/form/QuickAddCustomerModal.tsx', "register('phone' as any, {"],
  ['src/components/customers/CustomerPageParts.tsx', "register('phone', {"], // the customer page's strip (seen-customer-page-no-scroll-task.md)
] as const;

describe('the customer phone fields', () => {
  for (const [file, reg] of fields) {
    it(`${file}: left to right, and the form keeps its own blur`, () => {
      const src = readFileSync(file, 'utf8');
      const at = src.indexOf(reg);
      expect(at, 'formats inside register(), not by replacing onBlur').toBeGreaterThan(0);
      expect(src.slice(at, at + 400)).toContain('dir="ltr"');
    });
  }
});
