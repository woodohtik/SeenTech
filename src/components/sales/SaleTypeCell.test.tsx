// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const issue = vi.fn();
vi.mock('../../services/taxInvoiceService', () => ({ issueTaxInvoiceForOrder: (...a: unknown[]) => issue(...a) }));
const toast = { success: vi.fn(), error: vi.fn() };
vi.mock('../../contexts/ToastContext', () => ({ useToast: () => toast }));

import { SaleTypeCell } from './SaleTypeCell';

const t = ((k: string) => k) as any;
afterEach(() => { cleanup(); issue.mockReset(); toast.success.mockReset(); toast.error.mockReset(); });
const row = (o: Record<string, unknown>) => ({ id: 'ord-163', orderNumber: 163, status: 'delivered', totalAmount: 100, paidAmount: 100, ...o });

// seen-full-live-test-2026-12-13-task.md, م4 (ق2): #163 to #165 were paid and delivered with no invoice, and nothing issued one.
describe('«طلب بدون فاتورة» in the invoice list', () => {
  it('paid in full, no invoice, allowed: «إصدار فاتورة», which issues it and reloads the list', async () => {
    issue.mockResolvedValue({ ok: true });
    const onIssued = vi.fn();
    render(<SaleTypeCell order={row({})} t={t} canIssue onIssued={onIssued} />);
    expect(screen.getByText('sales_record.type_order')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'sales_record.issue_invoice' }));
    await waitFor(() => expect(onIssued).toHaveBeenCalled());
    expect(issue).toHaveBeenCalledWith('ord-163');
    expect(toast.success).toHaveBeenCalled();
  });
  it('refused by the server: the reason, and the list as it was', async () => {
    issue.mockResolvedValue({ ok: false, error: 'إصدار الفاتورة الضريبية يتطلب صلاحية الفواتير' });
    const onIssued = vi.fn();
    render(<SaleTypeCell order={row({})} t={t} canIssue onIssued={onIssued} />);
    fireEvent.click(screen.getByRole('button', { name: 'sales_record.issue_invoice' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('إصدار الفاتورة الضريبية يتطلب صلاحية الفواتير'));
    expect(onIssued).not.toHaveBeenCalled();
  });
  it('no button: part paid, cancelled, already invoiced, or not allowed', () => {
    for (const [o, can] of [[row({ paidAmount: 50 }), true], [row({ status: 'cancelled' }), true], [row({ invoiceNumber: 'INV-9' }), true], [row({}), false]] as const) {
      render(<SaleTypeCell order={o} t={t} canIssue={can} onIssued={() => {}} />);
      expect(screen.queryByRole('button')).toBeNull();
      cleanup();
    }
  });
  it('the click on the button does not also open the row', () => {
    issue.mockResolvedValue({ ok: true });
    const openRow = vi.fn();
    render(<div onClick={openRow}><SaleTypeCell order={row({})} t={t} canIssue onIssued={() => {}} compact /></div>);
    fireEvent.click(screen.getByRole('button', { name: 'sales_record.issue_invoice' }));
    expect(openRow).not.toHaveBeenCalled();
  });
});
