/**
 * seen-order-page-no-scroll-task.md: «إنشاء طلب جديد» is its own page
 * (/orders/new), so the till is left while a tailoring order is made. What
 * the cashier had in progress -- the cart, the customer, the discount -- is
 * kept for this tab and put back when the till opens again.
 */
const KEY = 'seen.pos.resume';

export interface PosResume<Item = unknown, Customer = unknown> {
  tenantId: string;
  cart: Item[];
  customer: Customer | null;
  discountType: 'percent' | 'fixed';
  discountValue: number;
}

export function savePosResume(state: PosResume): void {
  try {
    if (!state.cart.length && !state.customer && !state.discountValue) { sessionStorage.removeItem(KEY); return; }
    sessionStorage.setItem(KEY, JSON.stringify(state));
  } catch { /* storage full or blocked: the till starts empty, as before */ }
}

export function readPosResume<Item, Customer>(tenantId: string): PosResume<Item, Customer> | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const state = JSON.parse(raw) as PosResume<Item, Customer>;
    return state?.tenantId === tenantId && Array.isArray(state.cart) ? state : null;
  } catch {
    return null;
  }
}

export function clearPosResume(): void {
  try { sessionStorage.removeItem(KEY); } catch { /* nothing kept */ }
}
