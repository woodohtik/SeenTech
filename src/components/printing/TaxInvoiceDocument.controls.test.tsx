// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, d?: unknown) => (typeof d === 'string' ? k : k), i18n: { language: 'ar' } }) }));
vi.mock('../../hooks/useVerticalConfig', () => ({ useVerticalConfig: () => ({ orderItemFields: [] }) }));
vi.mock('../../services/employeeAuditService', () => ({ logEmployeeAction: vi.fn() }));
vi.mock('../../services/zatcaService', () => ({ generateZatcaQR: () => 'qr' }));
vi.mock('../../contexts/ToastContext', () => ({ useToast: () => ({ error: vi.fn() }) }));
const download = vi.fn();
const attach = vi.fn();
vi.mock('../../utils/pdfGenerator', () => ({ downloadInvoicePDF: (...a: unknown[]) => download(...a), shareOrDownloadInvoicePDF: (...a: unknown[]) => attach(...a) }));
const wa = vi.fn();
vi.mock('../../utils/whatsapp', () => ({ openWhatsApp: (...a: unknown[]) => wa(...a), whatsappMessage: () => 'msg' }));
const print = vi.fn().mockResolvedValue({ ok: true });
vi.mock('../../utils/printManager', () => ({ printElementDetailed: (...a: unknown[]) => print(...a), getConfiguredPaperSize: (d: string) => d }));
vi.mock('./TaxInvoice', () => ({ default: () => <div data-testid="a4" /> }));
vi.mock('./SimplifiedTaxInvoice', () => ({ default: () => <div data-testid="simplified" /> }));

import { TaxInvoiceDocument, type TaxInvoiceActions } from './TaxInvoiceModal';

afterEach(cleanup);

const INVOICE = { id: 'inv-1', tenantId: 't1', invoiceNumber: 'INV-7', totalAmount: 100, taxAmount: 13.04, paidAmount: 30, items: [], issuedAt: '2026-12-10T00:00:00Z' } as any;
const TENANT = { id: 't1', name: 'محل' } as any;

// seen-order-invoice-partial-payment-task.md, phase 3-B: the screen after a save puts the invoice's buttons in its own column.
describe('the tax invoice document\'s buttons', () => {
  it('everywhere else: the bar over the invoice, as it was', () => {
    render(<TaxInvoiceDocument order={INVOICE} tenant={TENANT} onClose={() => {}} />);
    expect(screen.getByRole('button', { name: /tax_invoices\.print/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /sales_record\.download_pdf/ })).toBeTruthy();
  });

  it('controls="none": no bar, the same invoice', () => {
    render(<TaxInvoiceDocument order={INVOICE} tenant={TENANT} onClose={() => {}} controls="none" />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(document.querySelector('#print-area')).toBeTruthy();
    expect(screen.getByTestId('simplified')).toBeTruthy();
  });

  it('the same print, PDF, WhatsApp and attach, called from outside', async () => {
    const actions = React.createRef<TaxInvoiceActions>();
    render(<TaxInvoiceDocument order={INVOICE} tenant={TENANT} onClose={() => {}} controls="none" actionsRef={actions} />);
    await act(async () => { await actions.current!.print(); });
    expect(print).toHaveBeenCalledWith('print-area', expect.objectContaining({ paperSize: '80mm' }));
    await act(async () => { await actions.current!.downloadPdf(); });
    expect(download).toHaveBeenCalledWith('print-area', 'Invoice-INV-7.pdf');
    act(() => { actions.current!.shareWhatsApp(); });
    expect(wa).toHaveBeenCalledWith({ message: 'msg', kind: 'customer' });
    await act(async () => { await actions.current!.attachPdf(); });
    expect(attach).toHaveBeenCalledWith('print-area', 'Invoice-INV-7.pdf', 'msg');
  });
});
