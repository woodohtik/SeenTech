// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

// seen-invoice-after-delivery-payment-task.md: «الفاتورة» of the orders page (openInvoiceView), and the same window
// opened by itself after a delivery or a payment (showInvoiceAfter): quiet without the permission or when it cannot be read,
// focus on «طباعة», Esc closes it alone and the focus goes back.
const { readInvoice, readShop, print } = vi.hoisted(() => ({ readInvoice: vi.fn(), readShop: vi.fn(), print: vi.fn(async () => ({ ok: true })) }));
const t = (k: string) => k;
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t, i18n: { language: 'ar' } }) }));
vi.mock('../../lib/supabase/client', () => ({ supabase: {} }));
vi.mock('../../services/taxInvoiceService', () => ({ fetchTaxInvoiceForOrder: (...a: unknown[]) => readInvoice(...a) }));
vi.mock('../../services/invoiceShop', () => ({ fetchShopForInvoice: (...a: unknown[]) => readShop(...a) }));
vi.mock('../printing/useOrderPayments', () => ({ useOrderPayments: () => undefined }));
vi.mock('../../hooks/useVerticalConfig', () => ({ useVerticalConfig: () => ({ orderItemFields: [] }) }));
vi.mock('../../services/employeeAuditService', () => ({ logEmployeeAction: vi.fn() }));
vi.mock('../../contexts/ToastContext', () => ({ useToast: () => ({ error: vi.fn() }) }));
vi.mock('../../utils/printManager', () => ({ printElementDetailed: (...a: unknown[]) => (print as any)(...a), getConfiguredPaperSize: (d: string) => d }));
vi.mock('../printing/TaxInvoice', () => ({ default: () => null }));
vi.mock('../printing/SimplifiedTaxInvoice', () => ({ default: ({ invoiceNumber }: any) => <p>{`tax ${invoiceNumber}`}</p> }));
vi.mock('../printing/UntaxedInvoice', () => ({ default: ({ orderNumber, totals }: any) => <p>{`untaxed ${orderNumber} ${totals.paidAmount}/${totals.remainingAmount}`}</p> }));

import { useOrderInvoice } from './useOrderInvoice';

const order = (over: object = {}) => ({ id: 'O1', orderNumber: '77', tenantId: 'T1', customerName: 'عميل', totalAmount: 575, paidAmount: 575, remainingAmount: 0, items: [], ...over }) as any;
const invoiceOf = (id: string) => ({ invoice: { id: `I-${id}`, tenantId: 'T1', invoiceNumber: id, orderId: id, totalAmount: 575, taxAmount: 75, paidAmount: 575, remainingAmount: 0, items: [], issuedAt: '2026-12-16T00:00:00Z' }, tenant: { id: 'T1' } });
const SHOP = { id: 'T1', name: 'محل', taxSettings: { enabled: true } } as any;

const said = vi.fn();
let page: ReturnType<typeof useOrderInvoice>;
function Page({ can = true, tenant = SHOP }: { can?: boolean; tenant?: any }) {
  page = useOrderInvoice({ tenantId: 'T1', tenant, canViewInvoice: can, i18n: { language: 'ar' } as any, t: t as any, money: (n) => <span>{Number(n).toFixed(2)}</span>, toastError: said });
  return <main id="tour-dashboard-container" tabIndex={-1}>{page.invoiceWindow}</main>;
}
const after = (o: any) => act(() => page.showInvoiceAfter(o));
const windowOpen = () => screen.queryByRole('dialog', { name: 'orders.invoice' });

afterEach(cleanup);
beforeEach(() => {
  vi.clearAllMocks();
  readInvoice.mockImplementation(async (_t: string, id: string) => invoiceOf(id));
  readShop.mockResolvedValue(SHOP);
});

describe('after a delivery or a payment', () => {
  it('the order\'s tax invoice opens by itself, with focus on «طباعة», and prints nothing by itself', async () => {
    render(<Page />);
    await after(order());
    expect(windowOpen()!.textContent).toContain('tax O1');
    expect((document.activeElement as HTMLElement).textContent).toContain('tax_invoices.print');
    expect(print).not.toHaveBeenCalled();
    fireEvent.click(document.activeElement!); // Enter on the focused button
    await waitFor(() => expect(print).toHaveBeenCalledTimes(1));
  });

  it('Esc closes it, and only it; the focus goes back to the page', async () => {
    const page2 = vi.fn();
    window.addEventListener('keydown', page2);
    render(<Page />);
    await after(order());
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    window.removeEventListener('keydown', page2);
    await waitFor(() => expect(windowOpen()).toBeNull());
    expect(page2).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(document.getElementById('tour-dashboard-container'));
  });

  it('without invoices.view: nothing, and no message', async () => {
    render(<Page can={false} />);
    await after(order());
    expect(readInvoice).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(said).not.toHaveBeenCalled();
  });

  it('a read that fails: nothing, and no message -- not a receipt saying there is no invoice', async () => {
    readInvoice.mockRejectedValue(new Error('offline'));
    render(<Page />);
    await after(order());
    expect(readInvoice).toHaveBeenCalledWith('T1', 'O1', true);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(said).not.toHaveBeenCalled();
  });

  it('no tax invoice: the receipt, focus on its «طباعة», Esc closes it', async () => {
    readInvoice.mockResolvedValue(null);
    render(<Page />);
    await after(order({ paidAmount: 200, remainingAmount: 375 }));
    expect(screen.getByRole('dialog', { name: 'orders.saved_screen.doc_receipt' }).textContent).toContain('375.00');
    expect((document.activeElement as HTMLElement).hasAttribute('data-invoice-print')).toBe(true);
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('a shop with no tax: its «فاتورة» with the new numbers, the shop read when the screen has not got it', async () => {
    readShop.mockResolvedValue({ ...SHOP, taxSettings: { enabled: false } });
    render(<Page tenant={null} />);
    await after(order({ paidAmount: 200, remainingAmount: 375 }));
    expect(windowOpen()!.textContent).toContain('untaxed 77 200/375');
    expect(readInvoice).not.toHaveBeenCalled();
  });

  it('another order asked for meanwhile: the last one only', async () => {
    let late: (v: unknown) => void = () => {};
    readInvoice.mockImplementationOnce(() => new Promise((ok) => { late = ok; }));
    render(<Page />);
    act(() => { void page.showInvoiceAfter(order()); });
    await act(() => page.openInvoiceView(order({ id: 'O2' })));
    await act(async () => { late(invoiceOf('O1')); });
    expect(windowOpen()!.textContent).toContain('tax O2');
  });
});

describe('its button «الفاتورة», as before', () => {
  it('without invoices.view it says so', async () => {
    render(<Page can={false} />);
    await act(() => page.openInvoiceView(order()));
    expect(said).toHaveBeenCalledWith('orders.no_invoice_permission');
    expect(windowOpen()).toBeNull();
  });

  it('opens the invoice, or the receipt when there is none', async () => {
    render(<Page />);
    await act(() => page.openInvoiceView(order()));
    expect(windowOpen()!.textContent).toContain('tax O1');
    act(() => page.closeInvoice());
    await waitFor(() => expect(windowOpen()).toBeNull());
    readInvoice.mockResolvedValue(null);
    await act(() => page.openInvoiceView(order()));
    expect(screen.getByRole('dialog', { name: 'orders.saved_screen.doc_receipt' })).toBeTruthy();
  });
});
