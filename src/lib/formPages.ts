/**
 * The pages whose save bar sits on the screen's bottom edge: no room kept
 * under them for the assistant's button, which they hide
 * (seen-order-page-no-scroll-task.md; seen-customer-page-style-prefs-home-tab-task.md).
 */
export function isFormPage(pathname: string): boolean {
  return pathname === '/orders/new' || pathname === '/customers/new' || /^\/customers\/[^/]+\/edit$/.test(pathname);
}

/**
 * The pages that are the window's height and never scroll
 * (seen-quick-start-and-no-scroll-order-task.md): «الوصول السريع», the new
 * order with its pieces' pages, and «إضافة عميل» / «تعديل بيانات العميل»
 * (seen-customer-page-no-scroll-task.md). The shell holds them to the window,
 * and hides the assistant's button there too: it would sit on a tile.
 */
export function isFitPage(pathname: string): boolean {
  return pathname === '/start' || isFocusPage(pathname);
}

/**
 * The new order, in all its steps (phase 3 item 6, question 4), and the
 * customer's page (seen-customer-page-no-scroll-task.md, question 1): the
 * shell gives them the room -- the sidebar folded to its icons while one is
 * open (the person's own saved choice untouched, and back as it was on
 * leaving), and the bars above the page (the setup list, the subscription's
 * notice) kept for the other pages.
 */
export function isFocusPage(pathname: string): boolean {
  return isFormPage(pathname);
}
