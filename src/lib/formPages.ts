/**
 * The pages whose save bar sits on the screen's bottom edge: no room kept
 * under them for the assistant's button, which they hide
 * (seen-order-page-no-scroll-task.md; seen-customer-page-style-prefs-home-tab-task.md).
 */
export function isFormPage(pathname: string): boolean {
  return pathname === '/orders/new' || pathname === '/customers/new' || /^\/customers\/[^/]+\/edit$/.test(pathname);
}
