import { describe, expect, it } from 'vitest';
import { isFitPage, isFormPage, isFocusPage } from './formPages';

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
// height, and the ones the shell folds its sidebar for; the customer's pages
// joined them in seen-customer-page-no-scroll-task.md (phase 2, question 1).
describe('isFitPage and isFocusPage', () => {
  it("«الوصول السريع», the new order and the customer's pages are held to the window", () => {
    for (const p of ['/start', '/orders/new', '/customers/new', '/customers/c1/edit']) expect(isFitPage(p), p).toBe(true);
    for (const p of ['/orders', '/customers', '/customers/c1', '/sales', '/start/x']) expect(isFitPage(p), p).toBe(false);
  });
  it("the new order and the customer's pages fold the sidebar and hide the bars above the page", () => {
    for (const p of ['/orders/new', '/customers/new', '/customers/c1/edit']) expect(isFocusPage(p), p).toBe(true);
    for (const p of ['/start', '/orders', '/orders/new/x', '/customers', '/customers/c1']) expect(isFocusPage(p), p).toBe(false);
  });
});
