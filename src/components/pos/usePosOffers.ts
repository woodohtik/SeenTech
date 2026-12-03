import { useMemo } from 'react';
import { useCartOffers } from '../../hooks/useCartOffers';
import { posOfferLines } from '../../lib/offers/offersCart';
import { offersFromSnapshot, type InvoiceOffer } from '../../lib/offers/invoiceOffers';

type CartLine = { type?: string; itemId?: string; price?: unknown; quantity?: unknown; garmentType?: string | null };
type CatalogItem = { id: string; category_key?: string | null; is_service?: boolean | null };
type PriceLevelCustomer = { priceLevel?: string | null; price_level?: string | null } | null | undefined;

/**
 * seen-promotional-offers-task.md, phase 7: the till's offers -- what the
 * cart earns, «بدون عرض», and the cart with each line's share for the
 * totals. create_pos_sale works the offers out again (less `excluded`) and
 * its figure is what is saved and printed; `differs` says when the two
 * disagree (an offer that changed or ended meanwhile), so the cashier knows.
 */
export function usePosOffers<T extends CartLine>(
  tenantId: string | null | undefined, branchId: string | null | undefined,
  cart: T[], catalog: ReadonlyArray<CatalogItem>, customer: PriceLevelCustomer,
) {
  const lines = useMemo(() => posOfferLines(cart, catalog, customer), [cart, catalog, customer]);
  const { offers, toggle, excluded } = useCartOffers(tenantId, branchId, lines);
  const pricedCart = useMemo(() => cart.map((c, i) => ({ ...c, offerDiscount: offers.lineDiscounts[i] || 0 })), [cart, offers]);
  const differs = (saleResult: { offer_discount?: unknown } | null | undefined) =>
    !!saleResult && saleResult.offer_discount != null && Math.abs(Number(saleResult.offer_discount) - offers.total) > 0.005;
  /** The receipt's offers: the server's when the sale reached it, else the ones shown (offline). */
  const receiptOffers = (saleResult: { applied_offers?: unknown } | null | undefined): InvoiceOffer[] =>
    saleResult && saleResult.applied_offers !== undefined ? offersFromSnapshot(saleResult.applied_offers) : offersFromSnapshot(offers.applied);
  return { offers, toggle, excluded, pricedCart, differs, receiptOffers };
}
