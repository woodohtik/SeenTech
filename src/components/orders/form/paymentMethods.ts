import { Clock, CreditCard, ShoppingBag, Truck, type LucideIcon } from 'lucide-react';

/**
 * `shortKey`: the name on the order's payment buttons where the whole name would break into two lines
 * (seen-home-order-login-polish-task.md, phase 2). The whole name stays the button's name for a screen
 * reader and on hover, and on the invoice and in the log.
 */
const PAYMENT_METHODS: ReadonlyArray<{ id: string; labelKey: string; shortKey?: string; icon: LucideIcon }> = [
  { id: 'cash', labelKey: 'common.payment_methods.cash', icon: ShoppingBag },
  { id: 'network', labelKey: 'common.payment_methods.network', icon: CreditCard },
  { id: 'cash_on_delivery', labelKey: 'common.payment_methods.cash_on_delivery', shortKey: 'common.payment_methods.cash_on_delivery_short', icon: Truck },
  { id: 'partial', labelKey: 'common.payment_methods.partial', icon: Clock },
];

export { PAYMENT_METHODS };
