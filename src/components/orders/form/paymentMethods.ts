import { CheckCircle2, Clock, CreditCard, ShoppingBag, SplitSquareHorizontal, Truck, type LucideIcon } from 'lucide-react';
import type { PayState } from '../../../utils/paymentStatus';

/**
 * The order's money in two rows (seen-order-invoice-partial-payment-task.md, phase 1, Q2):
 * - «الحالة»: worked out from what is paid against the total, never chosen. A press only moves what is paid:
 *   «عند الاستلام» empties it, «دفع جزئي» puts the cursor in it, «مدفوع» fills the total.
 * - «دفع بـ»: what the money was paid with, cash or network, shown once something is paid -- or both, part cash and
 *   part network (seen-split-payment-task.md, phase 2 c).
 *
 * `shortKey`: the name on the button where the whole name would break into two lines
 * (seen-home-order-login-polish-task.md, phase 2). The whole name stays the button's name for a screen
 * reader and on hover.
 */
const PAY_STATES: ReadonlyArray<{ id: PayState; labelKey: string; shortKey?: string; icon: LucideIcon }> = [
  { id: 'unpaid', labelKey: 'common.payment_methods.cash_on_delivery', shortKey: 'common.payment_methods.cash_on_delivery_short', icon: Truck },
  { id: 'partial', labelKey: 'common.payment_methods.partial', icon: Clock },
  { id: 'paid', labelKey: 'orders.pay_state.paid', icon: CheckCircle2 },
];

const PAID_WITH: ReadonlyArray<{ id: 'cash' | 'network' | 'split'; labelKey: string; icon: LucideIcon }> = [
  { id: 'cash', labelKey: 'common.payment_methods.cash', icon: ShoppingBag },
  { id: 'network', labelKey: 'common.payment_methods.network', icon: CreditCard },
  { id: 'split', labelKey: 'common.payment_methods.split', icon: SplitSquareHorizontal },
];

export { PAY_STATES, PAID_WITH };
