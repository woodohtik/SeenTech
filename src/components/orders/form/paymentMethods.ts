import { Clock, CreditCard, ShoppingBag, Truck } from 'lucide-react';

const PAYMENT_METHODS = [
  { id: 'cash', labelKey: 'common.payment_methods.cash', icon: ShoppingBag },
  { id: 'network', labelKey: 'common.payment_methods.network', icon: CreditCard },
  { id: 'cash_on_delivery', labelKey: 'common.payment_methods.cash_on_delivery', icon: Truck },
  { id: 'partial', labelKey: 'common.payment_methods.partial', icon: Clock },
];

export { PAYMENT_METHODS };
