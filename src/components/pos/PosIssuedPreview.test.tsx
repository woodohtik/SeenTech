// @vitest-environment jsdom
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { buildPosInvoiceData } from './posInvoiceData';
import { PosIssuedPreview } from './PosIssuedPreview';

// seen-b2b-tax-invoice-official-task.md, staging trial 12 December (INV-165): after a business sale the
// window showed the till receipt («فاتورة ضريبية مبسطة», «شكراً لزيارتكم») while its PDF and print were
// the A4 business invoice. The preview is the invoice that was issued.
const SHOP = { legalName: 'خياط الأناقة', trn: '310000000000003', address: 'الرياض', phone: '0110000000' };
const ORDER = {
  invoiceNumber: 'INV-165', issuedAt: '2026-12-12T13:54:00Z', paymentMethod: 'cash',
  customerName: 'مؤسسة الاختبار التجارية', items: [{ name: 'صنف تجربة', quantity: 1, price: 11 }],
  subTotal: 9.57, taxAmount: 1.43, discountAmount: 0, paidAmount: 11, total: 11, qrCode: 'qr',
};

describe('PosIssuedPreview', () => {
  it('a business invoice is previewed as the A4 invoice, with its buyer', () => {
    const data = buildPosInvoiceData({ ...ORDER, invoiceType: 'standard_b2b', customerVat: '300000000000003' }, { shop: SHOP })!;
    const { container } = render(<PosIssuedPreview data={data} />);
    expect(container.querySelector('[data-issued-preview="A4"]')).not.toBeNull();
    expect(container.textContent).toContain('مؤسسة الاختبار التجارية');
    expect(container.textContent).not.toContain('فاتورة ضريبية مبسطة');
    expect(container.textContent).not.toContain('شكراً لزيارتكم');
  });

  it('a simplified invoice is still the till receipt', () => {
    const data = buildPosInvoiceData({ ...ORDER, invoiceType: 'simplified' }, { shop: SHOP })!;
    const { container } = render(<PosIssuedPreview data={data} />);
    expect(container.querySelector('[data-issued-preview="80mm"]')).not.toBeNull();
    expect(container.textContent).toContain('فاتورة ضريبية مبسطة');
  });
});
