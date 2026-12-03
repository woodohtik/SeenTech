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
import { returnState, saleStatusBadge, SaleNumber, SaleTypeLabel } from './salesRecordLabels';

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
