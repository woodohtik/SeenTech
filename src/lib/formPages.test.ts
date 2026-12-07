import { describe, expect, it } from 'vitest';
import { isFitPage, isFormPage, isOrderFocusPage } from './formPages';

// seen-customer-page-style-prefs-home-tab-task.md: the customer page's save
// bar sits on the screen's bottom edge, like the order page's.
describe('isFormPage', () => {
  it('the order page and the two customer pages', () => {
    expect(isFormPage('/orders/new')).toBe(true);
    expect(isFormPage('/customers/new')).toBe(true);
    expect(isFormPage('/customers/0b1c-22/edit')).toBe(true);
  });
  it('not the lists', () => {
    for (const p of ['/customers', '/orders', '/customers/new/x', '/customers//edit', '/sales']) expect(isFormPage(p), p).toBe(false);
  });
});

// seen-quick-start-and-no-scroll-order-task.md: the pages that are the window's
// height, and the one the shell folds its sidebar for.
describe('isFitPage and isOrderFocusPage', () => {
  it('«الوصول السريع» and the new order are held to the window', () => {
    expect(isFitPage('/start')).toBe(true);
    expect(isFitPage('/orders/new')).toBe(true);
    for (const p of ['/orders', '/customers/new', '/sales', '/start/x']) expect(isFitPage(p), p).toBe(false);
  });
  it('only the new order folds the sidebar and hides the bars above the page', () => {
    expect(isOrderFocusPage('/orders/new')).toBe(true);
    for (const p of ['/start', '/orders', '/orders/new/x', '/customers/new']) expect(isOrderFocusPage(p), p).toBe(false);
  });
});
