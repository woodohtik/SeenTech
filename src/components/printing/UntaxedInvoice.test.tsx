// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('../CurrencySymbol', () => ({ CurrencySymbol: () => <span> ر.س</span> }));
vi.mock('react-barcode', () => ({ default: ({ value }: { value: string }) => <span data-barcode={value} /> }));
vi.mock('../../lib/invoiceLayout', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../lib/invoiceLayout')>();
  return { ...real, useInvoiceLayout: () => ({ ...real.DEFAULT_INVOICE_LAYOUT, shopTaxEnabled: false }) };
});

import UntaxedInvoice from './UntaxedInvoice';

afterEach(cleanup);

const PROPS = {
  orderNumber: '166',
  issueDate: '2026-12-10T06:56:00Z',
  paymentMethod: 'نقدي',
  paymentMethodEn: 'Cash',
  seller: { name: 'النعمان للخياطة', address: 'الرياض', phone: '0500000000', crNumber: '1010000000', logoUrl: 'https://example.test/logo.png', vatNumber: '300000000000003' },
  customerName: 'حسام',
  items: [{ name: 'ثوب تفصيل', quantity: 1, unitPrice: 120 }],
  totals: { discount: 0, grandTotal: 120, paidAmount: 120, remainingAmount: 0 },
};

// seen-order-sheet-untaxed-invoice-task.md, phases 4-5 (ق1).
describe('«فاتورة» for a shop not registered for VAT', () => {
  it('«فاتورة / Invoice», the line under it, the order\'s number, the customer, the line, the total, paid and left', () => {
    const { container } = render(<UntaxedInvoice {...PROPS} />);
    const text = container.textContent!;
    expect(text).toContain('فاتورة');
    expect(text).toContain('Invoice');
    expect(text).toContain('المنشأة غير مسجلة في ضريبة القيمة المضافة');
    expect(text).toContain('رقم الطلب');
    expect(text).toContain('#166');
    expect(text).toContain('النعمان للخياطة');
    expect(text).toContain('1010000000');
    expect(text).toContain('حسام');
    expect(text).toContain('ثوب تفصيل');
    expect(text).toContain('120.00');
    expect(text).toContain('0.00');
    expect(text).toContain('نقدي');
  });

  it('nothing about tax: no «ضريبية», no VAT, no VAT number, no QR', () => {
    const { container } = render(<UntaxedInvoice {...PROPS} />);
    const text = container.textContent!;
    expect(text).not.toContain('ضريبية');
    expect(text).not.toMatch(/VAT/i);
    expect(text).not.toContain('300000000000003');
    expect(text).not.toContain('الرقم الضريبي');
    expect(text).not.toContain('رقم الفاتورة');
    expect(container.querySelector('svg')).toBeNull(); // the QR is an svg; the logo is an img, the riyal mocked
  });

  it('a discount: the lines, the discount and the total add up', () => {
    const { container } = render(<UntaxedInvoice {...PROPS} items={[{ name: 'ثوب', quantity: 2, unitPrice: 100 }]} totals={{ discount: 20, grandTotal: 180, paidAmount: 50, remainingAmount: 130 }} />);
    const text = container.textContent!;
    expect(text).toContain('200.00');
    expect(text).toContain('-20.00');
    expect(text).toContain('180.00');
    expect(text).toContain('130.00');
  });

  it('prints in the same container as the thermal invoice', () => {
    const { container } = render(<UntaxedInvoice {...PROPS} />);
    expect(container.querySelector('#simplified-invoice-container')).toBeTruthy();
    expect(container.querySelector('[data-untaxed-invoice]')).toBeTruthy();
  });
});
