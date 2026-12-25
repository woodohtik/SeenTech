/**
 * «محل عرض» (seen-showcase-shop-task.md, question 4): a test shop shown to
 * customers ("سين للخياطة"). Set from the shop's row (tenants.is_showcase,
 * super admin only) and read by what a showcase should not show: the
 * test-data tools, the trial counter and the subscription notices, the
 * «مبروك» cards, «دليل أول طلب» and «أكمل التهيئة». It changes nothing on the
 * server's side; WhatsApp is not opened for it (utils/whatsapp.ts).
 * Off until the row says so.
 */
import { useSyncExternalStore } from 'react';

let on = false;
const listeners = new Set<() => void>();

export function setShowcaseShop(next: boolean): void {
  if (typeof document !== 'undefined') document.documentElement.classList.toggle('seen-showcase', next);
  if (on === next) return;
  on = next;
  listeners.forEach((l) => l());
}

export function isShowcaseShop(): boolean {
  return on;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useShowcaseShop(): boolean {
  return useSyncExternalStore(subscribe, isShowcaseShop, () => false);
}
