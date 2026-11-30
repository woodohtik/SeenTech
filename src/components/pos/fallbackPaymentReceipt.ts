// Shown instead of the real tax invoice when an order has none at all --
// orders created directly in "الطلبات" (not sold through POS's checkout)
// never get a tax_invoices row in the first place, so there's nothing
// real to fetch/show. A dead-end error there would be worse than a
// plain, clearly-not-a-tax-invoice payment confirmation.
interface FallbackPaymentReceipt {
  orderId: string;
  orderNumber: number;
  amountPaid: number;
  customerName: string;
  issuedAt: string;
}

export type { FallbackPaymentReceipt };
