// @vitest-environment jsdom
/**
 * seen-live-audit-round4-2026-12-03-task.md, M9: the sales log's «invoice
 * number» column showed the order number (#23) while the invoice was INV-22,
 * a tailoring order with no invoice was typed «فاتورة», and a sale returned in
 * full still read «مكتمل / تم التسليم».
 */
import React from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { returnState, saleStatusBadge, saleVatRate, SaleNumber, SaleTypeLabel } from './salesRecordLabels';

afterEach(cleanup);
const t = ((k: string) => k) as any;

describe('the sales log labels', () => {
  it('shows the real invoice number, and the order number marked as an order when there is none', () => {
    expect(render(<SaleNumber order={{ id: 'x', orderNumber: 23, invoiceNumber: 'INV-22' }} t={t} />).container.textContent).toBe('INV-22');
    cleanup();
    const text = render(<SaleNumber order={{ id: 'x', orderNumber: 24 }} t={t} />).container.textContent;
    expect(text).toContain('#24');
    expect(text).toContain('sales_record.order_ref');
  });

  it('types an order with no invoice as an order, not an invoice', () => {
    const text = render(<SaleTypeLabel order={{ id: 'x', orderNumber: 24 }} t={t} />).container.textContent;
    expect(text).toBe('sales_record.type_order');
  });

  it('knows a full and a partial return', () => {
    expect(returnState(60, 60)).toBe('returned');
    expect(returnState(60, 20)).toBe('partly_returned');
    expect(returnState(60, 0)).toBeNull();
    expect(returnState(60, undefined)).toBeNull();
  });

  it('a sale returned in full reads «returned», not «delivered»', () => {
    expect(saleStatusBadge({ status: 'delivered', totalAmount: 60, refundedAmount: 60 }, t).label).toBe('sales_record.status_returned');
    expect(saleStatusBadge({ status: 'delivered', totalAmount: 60 }, t).label).toBe('pos.delivered');
  });
});

// Round 4, found checking M1 on staging: the sales log's reprint of INV-22
// (no VAT, tax_rate 0) carved 7.83 of VAT out of 60 and titled it a tax
// invoice -- «tax_rate || taxRate» turned the rate 0 into «unknown», which
// falls back to 15% for old rows.
describe('the VAT rate of a reprint', () => {
  it('a sale stored at 0% prints at 0%', () => {
    expect(saleVatRate({ taxRate: 0, taxAmount: 0 }, true)).toBe(0);
  });
  it('a shop not registered for VAT prints at 0% whatever the row says', () => {
    expect(saleVatRate({ taxAmount: 0 }, false)).toBe(0);
  });
  it('an old row of a registered shop, with no stored rate, is still 15%', () => {
    expect(saleVatRate({ taxAmount: 15 }, true)).toBe(0.15);
  });
});
