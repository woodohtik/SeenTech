// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('../../PriceDisplay', () => ({ PriceDisplay: ({ amount }: { amount: number }) => <span>{Number(amount).toFixed(2)}</span> }));
const fetchInvoice = vi.fn();
vi.mock('../../../services/taxInvoiceService', () => ({ fetchTaxInvoiceForOrder: (...a: unknown[]) => fetchInvoice(...a) }));
const SHOP = { id: 't1', name: 'النعمان للخياطة', taxSettings: { enabled: false } };
const fetchShop = vi.fn().mockResolvedValue(SHOP);
vi.mock('../../../services/invoiceShop', () => ({ fetchShopForInvoice: (...a: unknown[]) => fetchShop(...a) }));
const toastError = vi.fn();
vi.mock('../../../contexts/ToastContext', () => ({ useToast: () => ({ error: toastError }) }));
const record = vi.fn();
vi.mock('./recordSkippedDeposit', () => ({ recordSkippedDeposit: (...a: unknown[]) => record(...a) }));
const invoiceActions = { print: vi.fn(), downloadPdf: vi.fn(), shareWhatsApp: vi.fn(), attachPdf: vi.fn(), printReceipt: vi.fn() };
vi.mock('../../printing/TaxInvoiceModal', () => ({
  TaxInvoiceDocument: ({ order, controls, actionsRef, untaxed }: { order: { invoiceNumber: string; paidAmount: number }; controls?: string; actionsRef?: React.Ref<unknown>; untaxed?: boolean }) => {
    React.useImperativeHandle(actionsRef, () => invoiceActions);
    return <div data-testid="tax-invoice" data-controls={controls} data-untaxed={untaxed ? '' : undefined}>{order.invoiceNumber} {order.paidAmount}</div>;
  },
}));

import OrderSavedSummary, { type SavedOrder } from './OrderSavedSummary';

afterEach(cleanup);

const ORDER = {
  order_number: 'ORD-0042', customer_name: 'عميل الاختبار', delivery_date: '2026-12-20T00:00:00Z',
  items: [{ garmentType: 'ثوب', quantity: 2, price: 150 }], discount_amount: 0, tax_amount: 45, total_amount: 345, paid_amount: 100,
};
const show = (saved: Partial<SavedOrder> = {}, on: { print?: () => void; done?: () => void } = {}) => render(
  <OrderSavedSummary saved={{ order: ORDER, queuedOffline: false, depositSkipped: false, ...saved }} title="إيصال طلب تفصيل"
    fallbackItems={[]} isRtl onPrint={on.print ?? (() => {})} onDone={on.done ?? (() => {})} />,
);

// seen-remove-pos-mens-tailoring-task.md, phase 3.
describe('the summary after an order is saved', () => {
  it('the order\'s number, customer, pieces and money, with «طباعة الإيصال» and «تم»', () => {
    const print = vi.fn();
    const done = vi.fn();
    show({}, { print, done });
    const receipt = document.querySelector('#tailoring-order-receipt')!;
    expect(receipt.textContent).toContain('إيصال طلب تفصيل');
    expect(receipt.textContent).toContain('ORD-0042');
    expect(receipt.textContent).toContain('عميل الاختبار');
    expect(receipt.textContent).toContain('ثوب × 2');
    expect(receipt.textContent).toContain('300.00'); // the piece's line: 150 x 2
    expect(receipt.textContent).toContain('345.00'); // the total
    expect(receipt.textContent).toContain('100.00'); // paid
    expect(receipt.textContent).toContain('245.00'); // what is left
    fireEvent.click(screen.getByRole('button', { name: /orders\.receipt_print/ }));
    expect(print).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'orders.saved_done' }));
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('an order saved with no network: the same summary, with «ينرسل لما يرجع النت»', () => {
    show({ queuedOffline: true, order: { ...ORDER, order_number: undefined } });
    const line = document.querySelector('[data-order-saved-offline]')!;
    expect(line.textContent).toContain('orders.saved_offline_sends_later');
    expect(document.querySelector('#tailoring-order-receipt')!.textContent).toContain('345.00');
    expect(screen.getByRole('button', { name: /orders\.receipt_print/ })).toBeTruthy();
  });

  it('online: no such line', () => {
    show();
    expect(document.querySelector('[data-order-saved-offline]')).toBeNull();
  });

  it('a deposit left out for want of a shift is said, not hidden', () => {
    show({ depositSkipped: true });
    expect(screen.getByRole('alert').textContent).toContain('orders.invoice_wait.title.deposit_skipped');
  });

  // seen-order-invoice-note-task.md (staging, 19 December): a company's order, or one with nothing paid, has no
  // invoice yet, so this receipt is what the customer takes -- with the note on it, lines kept; none when blank.
  it('the receipt carries the note on the invoice, and nothing when there is none', () => {
    show({ order: { ...ORDER, invoice_note: 'الاستلام بعد العيد\nوالقماش من العميل' } });
    const note = document.querySelector('#tailoring-order-receipt [data-testid="invoice-order-note"]')!;
    expect(note.textContent).toContain('ملاحظة / Note:');
    expect(note.querySelector('[data-note-text]')!.textContent).toBe('الاستلام بعد العيد\nوالقماش من العميل');
    cleanup();
    show({ order: { ...ORDER, invoice_note: null } });
    expect(document.querySelector('#tailoring-order-receipt [data-testid="invoice-order-note"]')).toBeNull();
  });

  it('the form\'s pieces stand in when the saved copy carries none', () => {
    render(<OrderSavedSummary saved={{ order: { ...ORDER, items: undefined }, queuedOffline: true, depositSkipped: false }} title="x"
      fallbackItems={[{ garmentType: 'سروال', quantity: 1, price: 80 }]} isRtl onPrint={() => {}} onDone={() => {}} />);
    expect(document.querySelector('#tailoring-order-receipt')!.textContent).toContain('سروال × 1');
  });
});

// seen-order-invoice-partial-payment-task.md, phase 3.
describe('after the save: the tax invoice, or the receipt and why', () => {
  const INVOICE = { invoice: { id: 'inv-1', invoiceNumber: 'INV-7', paidAmount: 30 }, tenant: { id: 't1' } };
  const taxShow = (saved: Partial<SavedOrder>, shift?: { ensure: () => Promise<'open' | 'skip' | 'cancel'>; currentShiftId: () => string | null }) => render(
    <OrderSavedSummary saved={{ order: { ...ORDER, id: 'o1', total_amount: 100, paid_amount: 30 }, queuedOffline: false, depositSkipped: false, ...saved }} title="x"
      fallbackItems={[]} isRtl onPrint={() => {}} onDone={() => {}} tenantId="t1" taxOn shift={shift} />,
  );
  afterEach(() => { fetchInvoice.mockReset(); record.mockReset(); toastError.mockReset(); });

  it('a deposit of 30: the order\'s own tax invoice shows in place of the receipt', async () => {
    fetchInvoice.mockResolvedValue(INVOICE);
    taxShow({});
    expect((await screen.findByTestId('tax-invoice')).textContent).toBe('INV-7 30');
    expect(fetchInvoice).toHaveBeenCalledWith('t1', 'o1');
    expect(document.querySelector('#tailoring-order-receipt')).toBeNull();
    expect(screen.getByRole('button', { name: 'orders.saved_done' })).toBeTruthy();
  });

  it('nothing paid: the receipt, with «الفاتورة الضريبية تطلع أول ما ينسدد أي مبلغ», and no invoice is looked for', () => {
    taxShow({ order: { ...ORDER, id: 'o1', total_amount: 100, paid_amount: 0 } });
    expect(document.querySelector('#tailoring-order-receipt')).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('orders.invoice_wait.title.unpaidorders.invoice_wait.detail.unpaid');
    expect(fetchInvoice).not.toHaveBeenCalled();
  });

  it('a shop with no tax: no line about a tax invoice, and no tax invoice looked for', () => {
    render(<OrderSavedSummary saved={{ order: { ...ORDER, id: 'o1', paid_amount: 0 }, queuedOffline: false, depositSkipped: false }} title="x"
      fallbackItems={[]} isRtl onPrint={() => {}} onDone={() => {}} tenantId="t1" taxOn={false} />);
    expect(document.querySelector('[data-invoice-wait]')).toBeNull();
    expect(fetchInvoice).not.toHaveBeenCalled();
  });

  it('the deposit left out: the line and «افتح الوردية وسجّل العربون», which opens the shift, records the same 30 by network, and shows the invoice', async () => {
    const skipped = { amount: 30, method: 'network' as const, operationId: 'op-1' };
    const ensure = vi.fn().mockResolvedValue('open');
    record.mockResolvedValue({ paidAmount: 30, remainingAmount: 70 });
    fetchInvoice.mockResolvedValue(INVOICE);
    taxShow({ order: { ...ORDER, id: 'o1', total_amount: 100, paid_amount: 0 }, skipped }, { ensure, currentShiftId: () => 'shift-9' });
    expect(screen.getByRole('alert').textContent).toContain('orders.invoice_wait.title.deposit_skipped');
    fireEvent.click(screen.getByRole('button', { name: 'orders.invoice_wait.open_shift_record' }));
    expect((await screen.findByTestId('tax-invoice')).textContent).toBe('INV-7 30');
    expect(ensure).toHaveBeenCalledTimes(1);
    expect(record).toHaveBeenCalledWith('o1', skipped, 'shift-9', expect.any(String));
  });

  it('the shift window closed without opening: nothing is recorded, and the line stays', async () => {
    const ensure = vi.fn().mockResolvedValue('cancel');
    taxShow({ order: { ...ORDER, id: 'o1', total_amount: 100, paid_amount: 0 }, skipped: { amount: 30, method: 'cash', operationId: 'op-2' } },
      { ensure, currentShiftId: () => null });
    fireEvent.click(screen.getByRole('button', { name: 'orders.invoice_wait.open_shift_record' }));
    await waitFor(() => expect(ensure).toHaveBeenCalled());
    expect(record).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toBeTruthy();
  });

  it('the database refuses: said, and the line stays', async () => {
    record.mockRejectedValue(new Error('no'));
    taxShow({ order: { ...ORDER, id: 'o1', total_amount: 100, paid_amount: 0 }, skipped: { amount: 30, method: 'cash', operationId: 'op-3' } },
      { ensure: vi.fn().mockResolvedValue('open'), currentShiftId: () => 's' });
    fireEvent.click(screen.getByRole('button', { name: 'orders.invoice_wait.open_shift_record' }));
    await waitFor(() => expect(toastError).toHaveBeenCalled());
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.queryByTestId('tax-invoice')).toBeNull();
  });
});

// seen-order-invoice-partial-payment-task.md, phase 3-B: the order and its buttons on one side, the document on the other.
describe('after the save: the order beside its document', () => {
  const INVOICE = { invoice: { id: 'inv-1', invoiceNumber: 'INV-7', paidAmount: 30 }, tenant: { id: 't1' } };
  const B2B = { invoice: { id: 'inv-2', invoiceNumber: 'INV-8', paidAmount: 150, isB2B: true }, tenant: { id: 't1' } };
  const ORDER_30 = { ...ORDER, id: 'o1', total_amount: 100, paid_amount: 30, items: [{ garmentType: 'ثوب', quantity: 1, price: 100 }] };
  const open = (saved: Partial<SavedOrder> = {}, on: { print?: () => void; done?: () => void; newOrder?: () => void } = {}, shift?: any) => render(
    <OrderSavedSummary saved={{ order: ORDER_30, queuedOffline: false, depositSkipped: false, ...saved }} title="إيصال طلب تفصيل"
      fallbackItems={[]} isRtl onPrint={on.print ?? (() => {})} onDone={on.done ?? (() => {})} onNewOrder={on.newOrder} tenantId="t1" taxOn shift={shift} />,
  );
  const card = () => document.querySelector('[data-saved-card]') as HTMLElement;
  const doc = () => document.querySelector('[data-saved-document]') as HTMLElement;
  const names = () => [...card().querySelectorAll('button')].map((b) => b.textContent!.trim());
  afterEach(() => { fetchInvoice.mockReset(); Object.values(invoiceActions).forEach((f) => f.mockReset()); });

  it('the card comes first (the right in Arabic), the document after it (the left)', async () => {
    fetchInvoice.mockResolvedValue(INVOICE);
    open();
    await screen.findByTestId('tax-invoice');
    expect(card().compareDocumentPosition(doc()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(doc().contains(screen.getByTestId('tax-invoice'))).toBe(true);
  });

  it('the card: ✓, the number, the customer, the pieces, the date, the money and the state of payment', () => {
    open({ order: { ...ORDER_30, paid_amount: 0 } });
    const text = card().textContent!;
    for (const part of ['orders.saved_screen.title', 'ORD-0042', 'عميل الاختبار', 'ثوب', '2026-12-20', '100.00', '0.00', 'common.payment_methods.cash_on_delivery_short']) expect(text).toContain(part);
    expect(card().querySelector('[data-saved-pay-state="unpaid"]')).toBeTruthy();
  });

  it('a tax invoice: no bar over it; «طباعة الفاتورة» first, then WhatsApp, PDF and attach, then «طلب جديد» and «تم»', async () => {
    fetchInvoice.mockResolvedValue(INVOICE);
    const newOrder = vi.fn();
    const done = vi.fn();
    open({}, { newOrder, done });
    expect((await screen.findByTestId('tax-invoice')).getAttribute('data-controls')).toBe('none');
    expect(names()).toEqual(['orders.saved_screen.print_invoice', 'tax_invoices.print_receipt', 'orders.saved_screen.whatsapp', 'orders.saved_screen.pdf', 'orders.saved_screen.attach_pdf', 'orders.saved_screen.new_order', 'orders.saved_done']);
    expect(card().querySelector('[data-saved-pay-state="partial"]')).toBeTruthy();
    expect(doc().textContent).toContain('orders.saved_screen.doc_simplified');
    expect(doc().textContent).toContain('80mm');
    fireEvent.click(screen.getByRole('button', { name: 'orders.saved_screen.print_invoice' }));
    expect(invoiceActions.print).toHaveBeenCalledTimes(1);
    // seen-simplified-invoice-no-trn-task.md, phase 4: «طباعة إيصال» under «طباعة الفاتورة».
    fireEvent.click(screen.getByRole('button', { name: 'tax_invoices.print_receipt' }));
    expect(invoiceActions.printReceipt).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'orders.saved_screen.whatsapp' }));
    expect(invoiceActions.shareWhatsApp).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'orders.saved_screen.pdf' }));
    expect(invoiceActions.downloadPdf).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'orders.saved_screen.attach_pdf' }));
    expect(invoiceActions.attachPdf).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'orders.saved_screen.new_order' }));
    expect(newOrder).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'orders.saved_done' }));
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('nothing paid: the receipt on the paper side, the reason in a box, «طباعة الإيصال» first', () => {
    const print = vi.fn();
    open({ order: { ...ORDER_30, paid_amount: 0 } }, { print, newOrder: () => {} });
    expect(doc().contains(document.querySelector('#tailoring-order-receipt'))).toBe(true);
    expect(doc().textContent).toContain('orders.saved_screen.doc_receipt');
    expect(card().querySelector('[data-invoice-wait="unpaid"]')).toBeTruthy();
    expect(names()).toEqual(['orders.receipt_print', 'orders.saved_screen.new_order', 'orders.saved_done']);
    fireEvent.click(screen.getByRole('button', { name: 'orders.receipt_print' }));
    expect(print).toHaveBeenCalledTimes(1);
  });

  it('the deposit left out: «افتح الوردية وسجّل العربون» first, then «طباعة الإيصال»', () => {
    open({ order: { ...ORDER_30, paid_amount: 0 }, skipped: { amount: 30, method: 'cash', operationId: 'op' } }, { newOrder: () => {} },
      { ensure: vi.fn(), currentShiftId: () => null });
    expect(names()).toEqual(['orders.invoice_wait.open_shift_record', 'orders.receipt_print', 'orders.saved_screen.new_order', 'orders.saved_done']);
    expect(card().querySelector('[data-invoice-wait="deposit_skipped"]')).toBeTruthy();
  });

  it('a company\'s tax invoice: A4, in the wider column', async () => {
    fetchInvoice.mockResolvedValue(B2B);
    open({ order: { ...ORDER_30, total_amount: 400, paid_amount: 150 } });
    await screen.findByTestId('tax-invoice');
    expect(doc().textContent).toContain('orders.saved_screen.doc_b2b');
    expect(doc().textContent).toContain('A4');
    expect(document.querySelector('[data-order-saved]')!.getAttribute('data-saved-wide')).toBe('');
  });

  it('no «طلب جديد» where nothing opens one', () => {
    open({ order: { ...ORDER_30, paid_amount: 0 } });
    expect(screen.queryByRole('button', { name: 'orders.saved_screen.new_order' })).toBeNull();
  });
});

// seen-order-sheet-untaxed-invoice-task.md, phase 4 (ق1, ق2): a shop not registered for VAT gets «فاتورة» after the save.
describe('after the save in a shop with no tax: «فاتورة»', () => {
  const ORDER_PAID = { ...ORDER, id: 'o1', order_number: 166, total_amount: 120, paid_amount: 120, tax_amount: 0, items: [{ garmentType: 'ثوب', quantity: 1, price: 120 }] };
  const open = (saved: Partial<SavedOrder> = {}, manager?: boolean, shift?: any) => render(
    <MemoryRouter>
      <OrderSavedSummary saved={{ order: ORDER_PAID, queuedOffline: false, depositSkipped: false, ...saved }} title="x"
        fallbackItems={[]} isRtl onPrint={() => {}} onDone={() => {}} onNewOrder={() => {}} tenantId="t1" taxOn={false} manager={manager} shift={shift} />
    </MemoryRouter>,
  );
  const card = () => document.querySelector('[data-saved-card]') as HTMLElement;
  const doc = () => document.querySelector('[data-saved-document]') as HTMLElement;
  const names = () => [...card().querySelectorAll('button')].map((b) => b.textContent!.trim());
  afterEach(() => { fetchInvoice.mockReset(); fetchShop.mockClear(); Object.values(invoiceActions).forEach((f) => f.mockReset()); });

  it('the «فاتورة» of the order on the paper side, numbered by the order; «طباعة الفاتورة» first, then WhatsApp, PDF and attach', async () => {
    open();
    const invoice = await screen.findByTestId('tax-invoice');
    expect(invoice.getAttribute('data-untaxed')).toBe('');
    expect(invoice.getAttribute('data-controls')).toBe('none');
    expect(invoice.textContent).toBe('166 120');
    expect(fetchShop).toHaveBeenCalledWith('t1');
    expect(fetchInvoice).not.toHaveBeenCalled();
    expect(document.querySelector('#tailoring-order-receipt')).toBeNull();
    expect(doc().textContent).toContain('orders.saved_screen.doc_untaxed');
    expect(doc().textContent).toContain('80mm');
    expect(names()).toEqual(['orders.saved_screen.print_invoice', 'tax_invoices.print_receipt', 'orders.saved_screen.whatsapp', 'orders.saved_screen.pdf', 'orders.saved_screen.attach_pdf', 'orders.saved_screen.new_order', 'orders.saved_done']);
    fireEvent.click(screen.getByRole('button', { name: 'orders.saved_screen.print_invoice' }));
    expect(invoiceActions.print).toHaveBeenCalledTimes(1);
    expect(document.querySelector('[data-invoice-wait]')).toBeNull();
  });

  it('the manager (owner or admin): the line under the card, with «الإعدادات الضريبية» to /settings?tab=tax', async () => {
    open({}, true);
    await screen.findByTestId('tax-invoice');
    const note = card().querySelector('[data-untaxed-note]')!;
    expect(note.textContent).toContain('orders.saved_screen.untaxed_note');
    const link = note.querySelector('a')!;
    expect(link.textContent).toBe('orders.saved_screen.untaxed_note_link');
    expect(link.getAttribute('href')).toBe('/settings?tab=tax');
  });

  it('anyone else: no such line', async () => {
    open({}, false);
    await screen.findByTestId('tax-invoice');
    expect(document.querySelector('[data-untaxed-note]')).toBeNull();
  });

  it('the deposit left out: «افتح الوردية وسجّل العربون» first and its reason, with the «فاتورة» beside', async () => {
    open({ order: { ...ORDER_PAID, paid_amount: 0 }, skipped: { amount: 30, method: 'cash', operationId: 'op' } }, false, { ensure: vi.fn(), currentShiftId: () => null });
    await screen.findByTestId('tax-invoice');
    expect(names()).toEqual(['orders.invoice_wait.open_shift_record', 'orders.saved_screen.print_invoice', 'tax_invoices.print_receipt', 'orders.saved_screen.whatsapp', 'orders.saved_screen.pdf', 'orders.saved_screen.attach_pdf', 'orders.saved_screen.new_order', 'orders.saved_done']);
    expect(card().querySelector('[data-invoice-wait="deposit_skipped"]')).toBeTruthy();
  });

  it('the shop read has tax on after all (its settings came late): never the «فاتورة», the receipt as before', async () => {
    fetchShop.mockResolvedValueOnce({ ...SHOP, taxSettings: { enabled: true } });
    open();
    await waitFor(() => expect(fetchShop).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByTestId('tax-invoice')).toBeNull();
    expect(document.querySelector('#tailoring-order-receipt')).toBeTruthy();
  });

  it('saved with no network: the receipt as before (no number yet), nothing looked for', () => {
    open({ queuedOffline: true, order: { ...ORDER_PAID, id: undefined, order_number: undefined } });
    expect(document.querySelector('#tailoring-order-receipt')).toBeTruthy();
    expect(fetchShop).not.toHaveBeenCalled();
    expect(screen.queryByTestId('tax-invoice')).toBeNull();
  });
});
