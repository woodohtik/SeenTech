import { cn } from '../../lib/utils';

/**
 * Where the assistant's floating button sits ([data-ai-fab] in Layout.tsx).
 * Bottom right on a phone; bottom left on a computer in Arabic, on every page.
 * «المبيعات» no longer moves it beside the sidebar, over the page
 * (seen-assistant-button-sales-side-task.md): while the cashier's cart is on
 * screen it is hidden instead, and «المساعد» sits at the end of the tab bar.
 * Hidden too while a window or a form page would be covered (finding 01). It
 * stays while the assistant is open: the panel lives inside it.
 */
export function aiFabClassName({ isRtl, assistantOpen, coversPage, posCartOnScreen }: {
  isRtl: boolean;
  assistantOpen: boolean;
  coversPage: boolean;
  posCartOnScreen: boolean;
}): string {
  return cn(
    'fixed bottom-6 right-6 z-50',
    (coversPage || posCartOnScreen) && !assistantOpen && 'hidden',
    // Under 1024 ✦ in the phone's top bar opens it (seen-mobile-first-task.md, ق2); open, the sheet lives here.
    !assistantOpen && 'max-lg:hidden',
    isRtl && 'lg:left-6 lg:right-auto',
  );
}
