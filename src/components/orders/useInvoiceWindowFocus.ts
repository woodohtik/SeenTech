import { useEffect, type RefObject } from 'react';
import { useIsPresent } from 'motion/react';
import { useDialogBehavior } from '../ui/DialogFrame';

/**
 * The invoice's window and the receipt's (seen-invoice-after-delivery-payment-task.md): focus on «طباعة», so Enter
 * prints; Esc closes this window and no other. They open by themselves after a payment, when the button that was
 * pressed is gone with its window: the focus then goes back to the window under it (the order's details), else the page.
 */
export function useInvoiceWindowFocus(panel: RefObject<HTMLElement | null>, onClose: () => void): void {
  const open = useIsPresent(); // false while it slides away
  useDialogBehavior(panel, onClose, open);
  useEffect(() => {
    if (!open) return;
    const own = panel.current;
    own?.querySelector<HTMLElement>('[data-invoice-print]')?.focus({ preventScroll: true });
    return () => {
      const at = document.activeElement;
      if (at && at !== document.body && !own?.contains(at)) return; // already back on what opened it
      const under = [...document.querySelectorAll<HTMLElement>('[role="dialog"][tabindex]')].filter((d) => d !== own && !own?.contains(d)).pop();
      (under ?? document.getElementById('tour-dashboard-container'))?.focus({ preventScroll: true });
    };
  }, [open, panel]);
}
