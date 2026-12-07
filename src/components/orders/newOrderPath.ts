/**
 * The address of «طلب جديد» (NewOrderPage) and where it goes back to. On
 * their own, so a page that only links to it does not load the order form.
 */
export type NewOrderFrom = 'orders' | 'customers' | 'pos' | 'home' | 'start';

export function newOrderBackTo(from: string | null): string {
  return from === 'pos' ? '/sales' : from === 'customers' ? '/customers' : from === 'home' ? '/dashboard' : from === 'start' ? '/start' : '/orders';
}

export function newOrderPath(from: NewOrderFrom, customerId?: string | null): string {
  const q = new URLSearchParams({ from });
  if (customerId) q.set('customerId', customerId);
  return `/orders/new?${q.toString()}`;
}
