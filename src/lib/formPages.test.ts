import { describe, expect, it } from 'vitest';
import { isFormPage } from './formPages';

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
