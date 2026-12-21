// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));
vi.mock('react-barcode', () => ({ default: ({ value }: { value: string }) => <span data-barcode={value} /> }));
vi.mock('../../hooks/useVerticalConfig', () => ({ useVerticalConfig: () => ({ orderItemFields: [] }) }));
vi.mock('../../services/employeeAuditService', () => ({ logEmployeeAction: vi.fn() }));
vi.mock('../../contexts/ToastContext', () => ({ useToast: () => ({ error: vi.fn() }) }));
vi.mock('../../utils/pdfGenerator', () => ({ downloadInvoicePDF: vi.fn(), shareOrDownloadInvoicePDF: vi.fn() }));
vi.mock('../../utils/whatsapp', () => ({ openWhatsApp: vi.fn(), whatsappMessage: () => 'msg' }));
vi.mock('../../utils/printManager', () => ({ printElementDetailed: vi.fn(), getConfiguredPaperSize: (d: string) => d }));
vi.mock('../../lib/tenantRow', () => ({ readTenantRow: vi.fn(), forgetTenantRow: vi.fn() }));

import { TaxInvoiceDocument } from './TaxInvoiceModal';
import { InvoiceOrderNote } from './InvoiceOrderNote';
import { untaxedInvoiceFromOrder, savedOrderForInvoice } from './untaxedInvoiceData';
import { mapOrderRow } from '../orders/mapOrderRow';

// seen-order-invoice-note-task.md, phase 4: the order's note for the customer, on every print of its invoice.
afterEach(cleanup);

const NOTE = 'الاستلام بعد العيد،\nوالقماش من العميل.';
const TENANT = { id: 't1', name: 'النعمان للخياطة', vatNumber: '300000000000003', phone: '0500000000' } as any;
const ORDER = {
  id: 'inv-1', orderId: 'o1', tenantId: 't1', invoiceNumber: 'INV-168', isB2B: false, issuedAt: '2026-12-16T07:15:00Z',
  customerName: 'عبدالله', items: [{ type: 'custom', garmentType: 'ثوب', price: 345, quantity: 1, taxType: 'inclusive' }],
  totalAmount: 345, taxAmount: 45, paidAmount: 100, payment_method: 'cash',
  // The operator's notes: never on an invoice.
  notes: 'الكبك مزدوج',
} as any;

const show = (order: any, untaxed = false) => render(<TaxInvoiceDocument order={order} tenant={TENANT} onClose={() => {}} controls="none" untaxed={untaxed} />);
const notes = () => [...document.querySelectorAll<HTMLElement>('[data-testid="invoice-order-note"]')];
const before = (a: Element, b: Element) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

describe('the note on the invoice', () => {
  it('80mm: «ملاحظة / Note:» and the text, its lines kept, after the payment and before the QR; the receipt has it too', () => {
    show({ ...ORDER, invoiceNote: NOTE });
    const [invoice, receipt] = notes();
    expect(invoice.closest('#print-area')).toBeTruthy();
    expect(receipt.closest('#print-area-receipt')).toBeTruthy();
    expect(invoice.textContent).toContain('ملاحظة / Note:');
    const text = invoice.querySelector('[data-note-text]')!;
    expect(text.textContent).toBe(NOTE);
    expect(text.className).toContain('whitespace-pre-line');
    expect(text.className).toContain('break-words');
    const area = document.getElementById('print-area')!;
    expect(before(area.querySelector('[data-pay-ar]')!, invoice)).toBe(true);
    expect(before(invoice, area.querySelector('svg[height="95"]')!)).toBe(true); // the QR (the first svg is the logo's)
    expect(document.body.textContent).not.toContain('الكبك مزدوج');
  });

  it('A4 for a business: a «ملاحظات / Notes» box under the totals', () => {
    show({ ...ORDER, isB2B: true, b2bCompanyName: 'مؤسسة', b2bTRN: '302643542762553', invoiceNote: NOTE });
    const a4 = document.querySelector('#standard-tax-invoice-container [data-testid="invoice-order-note"]')!;
    expect(a4.textContent).toContain('ملاحظات / Notes');
    expect(a4.textContent).toContain('والقماش من العميل.');
    expect(before(document.querySelector('#standard-tax-invoice-container .inv-tot')!, a4)).toBe(true);
    expect(document.body.textContent).not.toContain('الكبك مزدوج');
  });

  it('a shop with no tax: its «فاتورة» and its «إيصال» both have it', () => {
    show(untaxedInvoiceFromOrder({ id: 'o1', orderNumber: 168, tenantId: 't1', customerName: 'عبدالله', items: ORDER.items,
      totalAmount: 345, paidAmount: 100, paymentMethod: 'cash', invoiceNote: NOTE }), true);
    expect(notes().map((n) => n.closest('#print-area, #print-area-receipt')!.id)).toEqual(['print-area', 'print-area-receipt']);
    expect(notes()[0].textContent).toContain('ملاحظة / Note:');
  });

  it('no note, or spaces alone: nothing of it on any print', () => {
    show(ORDER);
    show({ ...ORDER, invoiceNote: '  \n ' });
    show({ ...ORDER, isB2B: true, b2bTRN: '302643542762553', invoiceNote: '' });
    expect(notes()).toHaveLength(0);
    expect(document.body.textContent).not.toContain('Note');
    const { container } = render(<><InvoiceOrderNote note={undefined} variant="roll" /><InvoiceOrderNote note=" " variant="a4" /></>);
    expect(container.innerHTML).toBe('');
  });

  it('the order as the pages read it carries its note: the orders list, the saved order, the shop with no tax', () => {
    expect((mapOrderRow({ id: 'o1', invoice_note: NOTE, notes: '' }) as any).invoiceNote).toBe(NOTE);
    expect(savedOrderForInvoice({ id: 'o1', invoice_note: NOTE }, 't1').invoiceNote).toBe(NOTE);
    expect(untaxedInvoiceFromOrder({ id: 'o1', tenantId: 't1', customerName: 'x', items: [], totalAmount: 0, paidAmount: 0 }).invoiceNote).toBeUndefined();
  });
});
