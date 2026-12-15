import type { OrderItem, OrderStatus, PaymentMethod } from '../../types';
import type { PaymentPart } from '../../utils/splitPayment';
import { encodeOrderB2BNotes, encodeInvoiceExtendedNotes } from '../../utils/b2bHelper';
import { cleanNationalAddress, type NationalAddress } from '../../shared/nationalAddress';

/**
 * seen-split-large-files-task.md, wave D: what the till sends to
 * create_pos_sale, cut out of POS.tsx's handleCheckout as it was. The money
 * figures are not here on purpose -- the server works them out (POS-01).
 */
export const isUuid = (val: string | undefined | null) =>
  val ? /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val) : false;

export interface PosSaleCustomer {
  customerId: string | null;
  customerName: string;
}

export interface PosSalePayment {
  paymentMethod: PaymentMethod;
  paidAmount: number;
  /** «نقدي + شبكة» (seen-split-payment-task.md, phase 3): what is paid now, in parts adding up to it. */
  paymentParts?: PaymentPart[];
  discountType: 'percent' | 'fixed';
  discountValue: number;
}

export interface PosSaleSettings {
  operationId: string;
  shiftId: string | null | undefined;
  orderStatus: OrderStatus | 'partial_delivered';
  timestamp: string;
  isB2B: boolean;
  b2bCompanyName: string;
  b2bTRN: string;
  /** The buyer's CR and national address, kept with the invoice (seen-b2b-tax-invoice-official-task.md). */
  b2bCr?: string;
  b2bAddress?: NationalAddress;
  invoiceType: string;
  excludedOffers: unknown;
  createdBy: string | undefined;
}

export function buildPosSalePayload(
  cart: OrderItem[],
  { customerId, customerName }: PosSaleCustomer,
  { paymentMethod, paidAmount, paymentParts, discountType, discountValue }: PosSalePayment,
  { operationId, shiftId, orderStatus, timestamp, isB2B, b2bCompanyName, b2bTRN, b2bCr, b2bAddress, invoiceType, excludedOffers, createdBy }: PosSaleSettings,
) {
  return {
        p_operation_id: operationId,
        p_order: {
          // branch_id/total_amount/tax_amount/discount_amount/tax_rate/
          // qr_code/order_number are no longer sent -- create_pos_sale now
          // derives branch_id from the open shift itself and computes every
          // money figure and both numbers server-side from the tenant's own
          // catalog/tax settings/role-based discount cap (POS-01). Sending
          // stale client-computed versions of them would just be ignored by
          // the RPC, so they're left out entirely rather than kept as dead
          // weight that looks authoritative but isn't.
          shift_id: (shiftId && isUuid(shiftId)) ? shiftId : null,
          customer_id: customerId,
          customer_name: customerName,
          status: orderStatus,
          payment_method: paymentMethod,
          // paid_amount is still the cashier's own input -- it's what they
          // actually received -- but the RPC now validates it against the
          // REAL total it computes, not the client's estimate.
          paid_amount: Number(paidAmount) >= 0 ? Number(paidAmount) : 0,
          // create_pos_sale checks them (app_check_payment_parts) and writes a payment for each.
          ...(paymentParts?.length ? { payment_parts: paymentParts.map(({ method, amount }) => ({ method, amount })) } : {}),
          order_date: timestamp,
          delivery_date: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
          notes: encodeOrderB2BNotes(isB2B ? b2bCompanyName : '', isB2B ? b2bTRN : ''),
        },
        p_items: cart.map(item => ({
          type: item.type,
          status: item.type === 'custom' ? orderStatus : null,
          item_id: (item.type === 'ready_made' && item.itemId && isUuid(item.itemId)) ? item.itemId : null,
          variant_id: (item.type === 'ready_made' && item.variantId && isUuid(item.variantId)) ? item.variantId : null,
          // The scanned roll (roll tracking): the metres come off it.
          roll_id: (item.type === 'ready_made' && (item as any).rollId && isUuid((item as any).rollId)) ? (item as any).rollId : null,
          name: item.name || item.garmentType || 'منتج مخصص',
          garment_type: item.garmentType || null,
          fabric: item.fabric || null,
          fabric_id: (item.type === 'custom' && item.fabricId) ? item.fabricId : null,
          quantity: Number(item.quantity) > 0 ? Number(item.quantity) : 1,
          // A length line's quantity is metres (Phase 5).
          selected_unit: (item as any).isLength ? 'meter' : (item.selectedUnit || null),
          consumed_meters: item.consumedMeters ? Number(item.consumedMeters) : null,
          price: Number(item.price) >= 0 ? Number(item.price) : 0,
          closure_type: item.closureType || null,
          closure_visibility: item.closureVisibility || null,
          collar_type: item.collarType || null,
          cuff_type: item.cuffType || null,
          pocket_type: item.pocketType || null,
          chest_style: item.chestStyle || null,
          shoulder_style: item.shoulderStyle || null,
          cutting_type: item.cuttingType || null,
          collar_padding: item.collarPadding || null,
          additions: item.additions || null,
          embroidery: item.embroidery || null,
          measurements: (item as any).measurements || {}
        })),
        p_invoice: {
          // invoice_number/subtotal are no longer read by the RPC either --
          // the server allocates its own sequential invoice number and
          // derives subtotal from its own totals (POS-01, POS-19).
          // discount_type/discount_value are the cashier's actual
          // intent -- the RPC caps the applied amount by the caller's own
          // role server-side and returns what was really applied.
          discount_type: discountType,
          discount_value: Number(discountValue) >= 0 ? Number(discountValue) : 0,
          excluded_offers: excludedOffers,
          vat_number: b2bTRN || null,
          notes: encodeInvoiceExtendedNotes({
            invoiceType: invoiceType,
            isB2B: invoiceType === 'standard_b2b',
            b2bCompanyName: isB2B ? b2bCompanyName : undefined,
            b2bCr: isB2B ? b2bCr : undefined,
            b2bAddress: isB2B && b2bAddress ? cleanNationalAddress(b2bAddress) : undefined,
            items: cart.map(item => ({
              name: item.name || item.garmentType || 'منتج مخصص',
              quantity: Number(item.quantity) > 0 ? Number(item.quantity) : 1,
              price: Number(item.price) >= 0 ? Number(item.price) : 0,
              type: item.type
            })),
            createdBy: createdBy || 'System'
          })
        }
      };
}
