import { describe, expect, it } from 'vitest';
import { untaxedInvoiceFromOrder, untaxedInvoiceView, savedOrderForInvoice } from './untaxedInvoiceData';

// seen-order-sheet-untaxed-invoice-task.md, phase 4 (ق1): a shop not registered for VAT gets «فاتورة» from the order itself.
const ORDER = {
  id: 'ord-uuid-1', orderNumber: 166, tenantId: 't1', customerName: 'حسام', totalAmount: 220, paidAmount: 120, discountAmount: 20,
  paymentMethod: 'cash', createdAt: '2026-12-10T06:56:00Z', trackingToken: 'tok-1',
  items: [{ type: 'custom', garmentType: 'ثوب تفصيل', quantity: 2, price: 120 }],
};

describe('the «فاتورة» of an order in a shop with no tax', () => {
  it('its number is the order\'s number, with no tax and no QR, and its money is the order\'s', () => {
    const inv = untaxedInvoiceFromOrder(ORDER) as any;
    expect(inv.invoiceNumber).toBe('166');
    expect(inv.orderId).toBe('ord-uuid-1');
    expect(inv.taxAmount).toBe(0);
    expect(inv.taxRate).toBe(0);
    expect(inv.qrCodeBase64).toBe('');
    expect(inv.sellerTRN).toBe('');
    expect(inv.isB2B).toBe(false);
    expect(inv.totalAmount).toBe(220);
    expect(inv.subTotal).toBe(220);
    expect(inv.paidAmount).toBe(120);
    expect(inv.remainingAmount).toBe(100);
    expect(inv.discount_amount).toBe(20);
    expect(inv.paymentMethod).toBe('cash');
    expect(inv.issuedAt).toBe('2026-12-10T06:56:00Z');
    expect(inv.trackingToken).toBe('tok-1');
    expect(inv.customerName).toBe('حسام');
  });

  it('a tailored line with no type of its own reads as tailored; a sold one keeps its name', () => {
    const inv = untaxedInvoiceFromOrder({ ...ORDER, items: [{ garmentType: 'ثوب', quantity: 1, price: 100 }, { type: 'ready_made', name: 'شماغ', quantity: 1, price: 50 }] as any });
    expect(inv.items.map((i: any) => i.type)).toEqual(['custom', 'ready_made']);
  });

  it('an order with no number yet: the first part of its id; paid more than the total: nothing left, never below zero', () => {
    const inv = untaxedInvoiceFromOrder({ ...ORDER, orderNumber: undefined, paidAmount: 300 });
    expect(inv.invoiceNumber).toBe('ord-uuid');
    expect(inv.remainingAmount).toBe(0);
  });

  it('the list\'s «الفاتورة»: only for a shop that has turned tax off; a shop with tax, or not read yet, keeps its own path', () => {
    const off = { id: 't1', name: 'النعمان', taxSettings: { enabled: false } } as any;
    const view = untaxedInvoiceView(ORDER as any, off)!;
    expect(view.untaxed).toBe(true);
    expect(view.tenant).toBe(off);
    expect(view.invoice.invoiceNumber).toBe('166');
    expect(untaxedInvoiceView(ORDER as any, { id: 't1', taxSettings: { enabled: true } } as any)).toBeNull();
    expect(untaxedInvoiceView(ORDER as any, { id: 't1' } as any)).toBeNull();
    expect(untaxedInvoiceView(ORDER as any, null)).toBeNull();
  });

  it('the order as saved (its row) reads the same as the list\'s order', () => {
    const row = { id: 'ord-uuid-1', order_number: 166, tenant_id: 't1', customer_name: 'حسام', total_amount: 220, paid_amount: 120, discount_amount: 20,
      payment_method: 'cash', created_at: '2026-12-10T06:56:00Z', tracking_token: 'tok-1', items: ORDER.items };
    expect(untaxedInvoiceFromOrder(savedOrderForInvoice(row, 't1'))).toEqual(untaxedInvoiceFromOrder(ORDER));
  });
});
