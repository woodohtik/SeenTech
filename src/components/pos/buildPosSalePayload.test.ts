import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { OrderItem } from '../../types';
import { buildPosSalePayload, type PosSaleCustomer, type PosSalePayment, type PosSaleSettings } from './buildPosSalePayload';

// seen-split-large-files-task.md, wave D: what POS.tsx's handleCheckout sends
// to create_pos_sale, pinned before the checkout moves to usePosCheckout.ts.
// These tests stay as they are after the move.

const OP = '11111111-1111-4111-8111-111111111111';
const SHIFT = '22222222-2222-4222-8222-222222222222';
const CUST = '33333333-3333-4333-8333-333333333333';
const ITEM = '44444444-4444-4444-8444-444444444444';
const VARIANT = '55555555-5555-4555-8555-555555555555';
const ROLL = '66666666-6666-4666-8666-666666666666';
const SERVICE = '77777777-7777-4777-8777-777777777777';
const NOW = new Date('2026-12-10T09:00:00.000Z');
const STAMP = '2026-12-10T09:00:00Z';

const walkIn: PosSaleCustomer = { customerId: null, customerName: 'عميل نقدي' };
const cash: PosSalePayment = { paymentMethod: 'cash', paidAmount: 115, discountType: 'fixed', discountValue: 0 };
const settings = (over: Partial<PosSaleSettings> = {}): PosSaleSettings => ({
  operationId: OP, shiftId: SHIFT, orderStatus: 'delivered', timestamp: STAMP,
  isB2B: false, b2bCompanyName: '', b2bTRN: '', invoiceType: 'simplified_b2c',
  excludedOffers: [], createdBy: 'سالم', ...over,
});
const thobe: OrderItem = { type: 'ready_made', itemId: ITEM, name: 'ثوب جاهز', quantity: 1, price: 115 };
const notes = (s: string, prefix = '__INVOICE_EXT_METADATA__:') => JSON.parse(s.slice(prefix.length));

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(NOW); });
afterEach(() => { vi.useRealTimers(); });

describe('buildPosSalePayload', () => {
  it('cash: the whole payload, with no money figure of its own', () => {
    const p = buildPosSalePayload([thobe], walkIn, cash, settings());
    expect(p.p_operation_id).toBe(OP);
    expect(p.p_order).toEqual({
      shift_id: SHIFT, customer_id: null, customer_name: 'عميل نقدي', status: 'delivered',
      payment_method: 'cash', paid_amount: 115, order_date: STAMP,
      delivery_date: '2026-12-17T09:00:00.000Z',
      notes: '__B2B_METADATA__:{"isB2B":false,"b2bCompanyName":"","b2bTRN":"","originalNotes":""}',
    });
    expect(p.p_items).toEqual([{
      type: 'ready_made', status: null, item_id: ITEM, variant_id: null, roll_id: null,
      name: 'ثوب جاهز', garment_type: null, fabric: null, fabric_id: null, quantity: 1,
      selected_unit: null, consumed_meters: null, price: 115,
      closure_type: null, closure_visibility: null, collar_type: null, cuff_type: null,
      pocket_type: null, chest_style: null, shoulder_style: null, cutting_type: null,
      collar_padding: null, additions: null, embroidery: null, measurements: {},
    }]);
    expect(p.p_invoice.discount_type).toBe('fixed');
    expect(p.p_invoice.discount_value).toBe(0);
    expect(p.p_invoice.excluded_offers).toEqual([]);
    expect(p.p_invoice.vat_number).toBeNull();
    expect(notes(p.p_invoice.notes)).toEqual({
      invoice_type: 'simplified_b2c', is_b2b: false,
      items: [{ name: 'ثوب جاهز', quantity: 1, price: 115, type: 'ready_made' }],
      created_by: 'سالم', original_notes: '',
    });
    for (const k of ['total_amount', 'tax_amount', 'discount_amount', 'branch_id', 'order_number', 'qr_code']) {
      expect(p.p_order).not.toHaveProperty(k);
    }
  });

  it('card (network)', () => {
    const p = buildPosSalePayload([thobe], walkIn, { ...cash, paymentMethod: 'network' }, settings());
    expect(p.p_order.payment_method).toBe('network');
    expect(p.p_order.paid_amount).toBe(115);
  });

  it('on credit: partial with nothing paid', () => {
    const p = buildPosSalePayload([thobe], walkIn, { ...cash, paymentMethod: 'partial', paidAmount: 0 }, settings());
    expect(p.p_order.payment_method).toBe('partial');
    expect(p.p_order.paid_amount).toBe(0);
  });

  it('part paid: the amount the cashier took; a negative one goes as 0', () => {
    expect(buildPosSalePayload([thobe], walkIn, { ...cash, paymentMethod: 'partial', paidAmount: 40 }, settings()).p_order.paid_amount).toBe(40);
    expect(buildPosSalePayload([thobe], walkIn, { ...cash, paymentMethod: 'partial', paidAmount: -5 }, settings()).p_order.paid_amount).toBe(0);
  });

  it('a percent discount and an amount discount go as typed; the server caps them', () => {
    const pct = buildPosSalePayload([thobe], walkIn, { ...cash, discountType: 'percent', discountValue: 10 }, settings());
    expect(pct.p_invoice).toMatchObject({ discount_type: 'percent', discount_value: 10 });
    const amt = buildPosSalePayload([thobe], walkIn, { ...cash, discountType: 'fixed', discountValue: 15.5 }, settings());
    expect(amt.p_invoice).toMatchObject({ discount_type: 'fixed', discount_value: 15.5 });
    const neg = buildPosSalePayload([thobe], walkIn, { ...cash, discountValue: -3 }, settings());
    expect(neg.p_invoice.discount_value).toBe(0);
  });

  it('B2B with a VAT number: the company and number in both notes, the number as vat_number', () => {
    const p = buildPosSalePayload([thobe], { customerId: CUST, customerName: 'شركة الأفق' }, cash,
      settings({ isB2B: true, b2bCompanyName: 'شركة الأفق', b2bTRN: '310123456700003', invoiceType: 'standard_b2b' }));
    expect(p.p_order.customer_id).toBe(CUST);
    expect(p.p_invoice.vat_number).toBe('310123456700003');
    expect(notes(p.p_order.notes, '__B2B_METADATA__:')).toEqual({
      isB2B: true, b2bCompanyName: 'شركة الأفق', b2bTRN: '310123456700003', originalNotes: '',
    });
    expect(notes(p.p_invoice.notes)).toMatchObject({ invoice_type: 'standard_b2b', is_b2b: true, b2b_company_name: 'شركة الأفق' });
  });

  it('cloth by the metre (2.75): metres as the quantity, the roll it comes off', () => {
    const cloth = { type: 'ready_made', itemId: ITEM, name: 'قماش', quantity: 2.75, price: 30, isLength: true, rollId: ROLL } as OrderItem;
    const [line] = buildPosSalePayload([cloth], walkIn, cash, settings()).p_items;
    expect(line).toMatchObject({ quantity: 2.75, selected_unit: 'meter', roll_id: ROLL, item_id: ITEM, price: 30 });
  });

  it('a variant: its id goes with the product', () => {
    const [line] = buildPosSalePayload([{ ...thobe, variantId: VARIANT }], walkIn, cash, settings()).p_items;
    expect(line).toMatchObject({ item_id: ITEM, variant_id: VARIANT });
  });

  it('a service with no stock goes like any line; ids that are not uuids go as null', () => {
    const service: OrderItem = { type: 'ready_made', itemId: SERVICE, name: 'كي', quantity: 0, price: 10 };
    const [line, bad] = buildPosSalePayload([service, { ...thobe, itemId: 'svc-1', variantId: 'v-1' }], walkIn, cash, settings()).p_items;
    expect(line).toMatchObject({ item_id: SERVICE, quantity: 1, price: 10 });
    expect(bad).toMatchObject({ item_id: null, variant_id: null });
  });

  it('inclusive, exclusive and exempt lines: the tax type is not sent, the server reads the product', () => {
    const lines: OrderItem[] = [
      { ...thobe, taxType: 'inclusive' as any },
      { ...thobe, taxType: 'exclusive' as any },
      { ...thobe, taxType: 'exempt' as any },
    ];
    const p = buildPosSalePayload(lines, walkIn, cash, settings());
    expect(p.p_items).toHaveLength(3);
    for (const line of p.p_items) {
      expect(line).not.toHaveProperty('tax_type');
      expect(line).not.toHaveProperty('taxType');
    }
    expect(p.p_items[0]).toEqual(p.p_items[2]);
  });

  it('a customer with no phone: only the id and the name go', () => {
    const p = buildPosSalePayload([thobe], { customerId: CUST, customerName: 'خالد' }, cash, settings());
    expect(p.p_order).toMatchObject({ customer_id: CUST, customer_name: 'خالد' });
    expect(JSON.stringify(p)).not.toMatch(/phone/);
  });

  it('a made-to-measure line: its status, cloth and measurements; no shift id when it is not a uuid', () => {
    const custom: OrderItem = { type: 'custom', garmentType: 'ثوب', fabric: 'قطن', fabricId: ITEM, quantity: 2, price: 200, collarType: 'saudi' } as OrderItem;
    (custom as any).measurements = { length: 58 };
    const p = buildPosSalePayload([custom], walkIn, cash, settings({ orderStatus: 'measurements_taken', shiftId: 'offline-shift', createdBy: undefined }));
    expect(p.p_order.shift_id).toBeNull();
    expect(p.p_items[0]).toMatchObject({
      type: 'custom', status: 'measurements_taken', item_id: null, name: 'ثوب', garment_type: 'ثوب',
      fabric: 'قطن', fabric_id: ITEM, quantity: 2, collar_type: 'saudi', measurements: { length: 58 },
    });
    expect(notes(p.p_invoice.notes).created_by).toBe('System');
  });
});

// seen-split-payment-task.md, phase 3: «نقدي + شبكة» at the till.
describe('a sale paid in parts', () => {
  it('sends both parts, and the way the till worked out', () => {
    const p = buildPosSalePayload([thobe], walkIn, { ...cash, paymentMethod: 'network', paymentParts: [{ method: 'cash', amount: 40 }, { method: 'network', amount: 75 }] }, settings());
    expect(p.p_order.payment_method).toBe('network');
    expect((p.p_order as Record<string, unknown>).payment_parts).toEqual([{ method: 'cash', amount: 40 }, { method: 'network', amount: 75 }]);
  });
  it('one way: no payment_parts at all, as before', () => {
    expect('payment_parts' in buildPosSalePayload([thobe], walkIn, cash, settings()).p_order).toBe(false);
  });
});
