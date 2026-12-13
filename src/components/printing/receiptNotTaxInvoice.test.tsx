// @vitest-environment jsdom
/**
 * seen-live-audit-round4-2026-12-03-task.md, M1 (founder question 1): a shop
 * not registered for VAT printed «فاتورة ضريبية مبسطة / Simplified Tax
 * Invoice» with an empty VAT number, a 0% VAT line and a ZATCA QR. Its sale
 * prints «إيصال / Receipt», like the public invoice page.
 *
 * seen-simplified-invoice-no-trn-task.md (the founder, 10 December, cancelling
 * M1): tax is on by default, and a shop without a VAT number prints the
 * simplified tax invoice -- the 15% tax and the QR, «الرقم الضريبي:» empty.
 * A receipt is now only the shop that turned tax off itself (Q3), or the
 * «طباعة إيصال» button (total only: no tax title, no number, no QR -- Q6).
 */
import React from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('qrcode.react', () => ({ QRCodeSVG: () => <svg data-qr="zatca" /> }));
vi.mock('react-barcode', () => ({ default: ({ value }: { value: string }) => <svg data-barcode={value} /> }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, d?: any) => (typeof d === 'string' ? d : k), i18n: { language: 'ar' } }),
}));
vi.mock('../../lib/tenantRow', () => ({ readTenantRow: vi.fn(), forgetTenantRow: vi.fn() }));

import SimplifiedTaxInvoice from './SimplifiedTaxInvoice';
import { DEFAULT_INVOICE_LAYOUT, type InvoiceLayoutState } from '../../lib/invoiceLayout';

afterEach(cleanup);

const sale = {
  invoiceNumber: 'INV-22',
  issueDate: '2026-12-03T12:57:00.000Z',
  paymentMethod: 'نقداً',
  seller: { name: 'محل', vatNumber: '', address: 'الرياض' },
  items: [{ id: '1', name: 'شماغ', quantity: 1, unitPrice: 60, taxType: 'exempt' as const }],
  totals: { subtotal: 60, discount: 0, taxableAmount: 60, vatAmount: 0, grandTotal: 60 },
  hidePrintButton: true,
};

const layout = (shopTaxEnabled: boolean): InvoiceLayoutState => ({ ...DEFAULT_INVOICE_LAYOUT, shopVatRate: shopTaxEnabled ? 0.15 : 0, shopTaxEnabled });

describe('a shop that turned tax off itself (Q3)', () => {
  it('prints a receipt: no tax title, no VAT number, no VAT line, no QR', () => {
    const { container } = render(<SimplifiedTaxInvoice {...sale} layout={layout(false)} />);
    const text = container.textContent || '';
    expect(text).toContain('إيصال');
    expect(text).toContain('Receipt');
    expect(text).not.toContain('ضريبية');
    expect(text).not.toMatch(/tax invoice/i);
    expect(text).not.toContain('الرقم الضريبي');
    expect(text).not.toContain('VAT');
    expect(container.querySelector('[data-qr]')).toBeNull();
    expect(text).toContain('60.00');
  });
});

describe('a registered shop', () => {
  it('still prints a simplified tax invoice with its VAT number', () => {
    const { container } = render(<SimplifiedTaxInvoice {...sale} seller={{ ...sale.seller, vatNumber: '300000000000003' }} layout={layout(true)} />);
    const text = container.textContent || '';
    expect(text).toContain('فاتورة ضريبية مبسطة');
    expect(text).toContain('300000000000003');
    expect(container.querySelector('[data-qr]')).not.toBeNull();
  });
});

// The founder's example: a thobe at 115, tax inclusive = 100 + 15.
const taxed = {
  ...sale,
  items: [{ id: '1', name: 'ثوب', quantity: 1, unitPrice: 115, taxType: 'inclusive' as const }],
  totals: { subtotal: 100, discount: 0, taxableAmount: 100, vatAmount: 15, grandTotal: 115 },
};

describe('a shop with tax on and no VAT number', () => {
  it('prints the simplified tax invoice: the 15% tax, the QR, «الرقم الضريبي:» empty', () => {
    const { container } = render(<SimplifiedTaxInvoice {...taxed} layout={layout(true)} />);
    const text = container.textContent || '';
    expect(text).toContain('فاتورة ضريبية مبسطة');
    expect(text).toContain('الرقم الضريبي:');
    expect(container.querySelector('[data-testid="vat-number-blank"]')).not.toBeNull();
    expect(text).toMatch(/15%/);
    expect(text).toContain('15.00');
    expect(text).toContain('100.00');
    expect(text).toContain('الإجمالي شامل الضريبة');
    expect(container.querySelector('[data-qr]')).not.toBeNull();
    expect(text).not.toContain('000000000000000');
  });
});

describe('«طباعة إيصال»', () => {
  it('prints the same taxed sale as a receipt: the total only -- no tax title, no number, no QR (Q6)', () => {
    const { container } = render(<SimplifiedTaxInvoice {...taxed} seller={{ ...sale.seller, vatNumber: '300000000000003' }} layout={layout(true)} asReceipt />);
    const text = container.textContent || '';
    expect(text).toContain('إيصال');
    expect(text).not.toContain('ضريبية');
    expect(text).not.toContain('الرقم الضريبي');
    expect(text).not.toContain('300000000000003');
    expect(text).not.toContain('VAT');
    // Each line too: no «الضريبة» / «قبل الضريبة» under it (seen on the 80mm preview).
    expect(text).not.toContain('الضريبة');
    expect(container.querySelector('[data-qr]')).toBeNull();
    expect(text).toContain('115.00');
  });
});
