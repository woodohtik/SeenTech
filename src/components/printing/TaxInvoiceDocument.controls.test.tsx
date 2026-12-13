// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, d?: unknown) => (typeof d === 'string' ? k : k), i18n: { language: 'ar' } }) }));
vi.mock('../../hooks/useVerticalConfig', () => ({ useVerticalConfig: () => ({ orderItemFields: [] }) }));
const audit = vi.fn();
vi.mock('../../services/employeeAuditService', () => ({ logEmployeeAction: (...a: unknown[]) => audit(...a) }));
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
vi.mock('./SimplifiedTaxInvoice', () => ({ default: ({ asReceipt }: { asReceipt?: boolean }) => <div data-testid="simplified" data-as-receipt={asReceipt ? '' : undefined} /> }));
vi.mock('./UntaxedInvoice', () => ({ default: ({ orderNumber, kind }: { orderNumber: string; kind?: string }) => <div data-testid="untaxed" data-kind={kind}>{orderNumber}</div> }));

import { TaxInvoiceDocument, type TaxInvoiceActions } from './TaxInvoiceModal';

afterEach(cleanup);

const INVOICE = { id: 'inv-1', tenantId: 't1', invoiceNumber: 'INV-7', totalAmount: 100, taxAmount: 13.04, paidAmount: 30, items: [], issuedAt: '2026-12-10T00:00:00Z' } as any;
const TENANT = { id: 't1', name: 'محل' } as any;

// seen-order-invoice-partial-payment-task.md, phase 3-B: the screen after a save puts the invoice's buttons in its own column.
describe('the tax invoice document\'s buttons', () => {
  it('everywhere else: the bar over the invoice, as it was', () => {
    render(<TaxInvoiceDocument order={INVOICE} tenant={TENANT} onClose={() => {}} />);
    expect(screen.getByRole('button', { name: /tax_invoices\.print$/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /sales_record\.download_pdf/ })).toBeTruthy();
  });

  it('controls="none": no bar, the same invoice', () => {
    render(<TaxInvoiceDocument order={INVOICE} tenant={TENANT} onClose={() => {}} controls="none" />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(document.querySelector('#print-area [data-testid="simplified"]')).toBeTruthy();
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

  // seen-order-sheet-untaxed-invoice-task.md, phase 4 (ق1): the orders list's window says «معاينة الفاتورة», not «الضريبية».
  it('untaxed, with its bar: the title is «معاينة الفاتورة», not the tax invoice one', () => {
    render(<TaxInvoiceDocument order={{ ...INVOICE, invoiceNumber: '166', taxAmount: 0 }} tenant={TENANT} onClose={() => {}} untaxed />);
    expect(screen.getByRole('heading', { level: 3 }).textContent).toBe('tax_invoices.preview_title_untaxed');
    expect(screen.getByRole('button', { name: /tax_invoices\.print$/ })).toBeTruthy();
  });

  // seen-order-sheet-untaxed-invoice-task.md, phase 4 (ق1): a shop with no tax, the same document and buttons.
  it('untaxed: «فاتورة» in place of the tax invoice, with the same print (80mm), PDF and WhatsApp, logged without «ضريبية»', async () => {
    const actions = React.createRef<TaxInvoiceActions>();
    render(<TaxInvoiceDocument order={{ ...INVOICE, invoiceNumber: '166', taxAmount: 0 }} tenant={TENANT} onClose={() => {}} controls="none" actionsRef={actions} untaxed />);
    expect(document.querySelector('#print-area [data-testid="untaxed"]')!.textContent).toBe('166');
    expect(screen.queryByTestId('simplified')).toBeNull();
    print.mockClear(); audit.mockClear();
    await act(async () => { await actions.current!.print(); });
    expect(print).toHaveBeenCalledWith('print-area', expect.objectContaining({ paperSize: '80mm' }));
    expect(String(audit.mock.calls[0][4])).not.toContain('ضريبية');
    await act(async () => { await actions.current!.downloadPdf(); });
    expect(download).toHaveBeenCalledWith('print-area', 'Invoice-166.pdf');
    act(() => { actions.current!.shareWhatsApp(); });
    expect(wa).toHaveBeenCalledWith({ message: 'msg', kind: 'customer' });
  });

  // seen-simplified-invoice-no-trn-task.md, phase 4: «طباعة إيصال» next to «طباعة».
  it('«طباعة إيصال» is next to «طباعة», and prints the same sale as a receipt on the thermal paper', async () => {
    const actions = React.createRef<TaxInvoiceActions>();
    render(<TaxInvoiceDocument order={INVOICE} tenant={TENANT} onClose={() => {}} actionsRef={actions} />);
    const names = screen.getAllByRole('button').map((b) => b.textContent?.trim());
    expect(names.indexOf('tax_invoices.print_receipt')).toBe(names.indexOf('tax_invoices.print') + 1);
    expect(document.querySelector('#print-area-receipt [data-testid="simplified"][data-as-receipt]')).toBeTruthy();
    expect(document.querySelector('#print-area [data-as-receipt]')).toBeNull();
    print.mockClear();
    await act(async () => { await actions.current!.printReceipt(); });
    expect(print).toHaveBeenCalledWith('print-area-receipt', expect.objectContaining({ paperSize: '80mm' }));
  });

  it('a shop that turned tax off: its receipt is the «إيصال» kind of its «فاتورة»', () => {
    render(<TaxInvoiceDocument order={{ ...INVOICE, invoiceNumber: '166', taxAmount: 0 }} tenant={TENANT} onClose={() => {}} controls="none" untaxed />);
    expect(document.querySelector('#print-area-receipt [data-testid="untaxed"]')!.getAttribute('data-kind')).toBe('receipt');
    expect(document.querySelector('#print-area [data-testid="untaxed"]')!.getAttribute('data-kind')).toBeNull();
  });
});
