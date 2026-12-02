import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// seen-live-audit-round2-2026-12-02-task.md, M8 and A2 (found on staging, 2 Dec 2026).
describe('the point-of-sale payment sheet', () => {
  const src = readFileSync('src/components/pos/PosPaymentSheet.tsx', 'utf8');
  it('the invoice type («ضريبية مبسطة / B2B») is only for a shop registered for VAT', () => {
    expect(src).toMatch(/\{\/\* Invoice Type \*\/\}\s*<div data-vat-only /);
  });
  it('«إصدار الفاتورة» stays in view at the bottom of the sheet, without scrolling', () => {
    const btn = src.slice(src.indexOf('onClick={handleCheckout}'), src.indexOf("{t('pos.issue_invoice')}"));
    expect(btn).toContain('sticky bottom-0');
  });
  it('the sheet is a dialog for screen readers', () => {
    expect(src).toMatch(/dir=\{isRtl \? 'rtl' : 'ltr'\} role="dialog" aria-modal="true" aria-label=\{t\('pos\.complete_order'\)\}/);
  });
});
