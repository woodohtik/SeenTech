import { describe, expect, it } from 'vitest';
import { MILESTONE_KEYS, milestoneAction, topMilestone } from './milestones';

const all = () => true;
const none = () => false;

describe('milestones (seen-first-time-celebrations-task.md, question 1)', () => {
  it('lists the eleven milestones', () => {
    expect(MILESTONE_KEYS).toEqual([
      'first_customer', 'first_fabric', 'first_order', 'first_payment', 'first_delivery',
      'first_employee', 'first_sale', 'setup_done', 'orders_10', 'orders_100', 'first_product',
    ]);
  });

  it('several at once: the order comes first (question 5)', () => {
    expect(topMilestone(['first_payment', 'first_order'])).toBe('first_order');
    expect(topMilestone(['first_customer', 'first_fabric'])).toBe('first_customer');
    expect(topMilestone(['first_order', 'orders_10'])).toBe('orders_10');
    expect(topMilestone([])).toBeNull();
  });

  it('first customer: «طلب جديد», not from the order page itself', () => {
    const env = { pathname: '/customers', shopHasOrders: false, hasPermission: all };
    expect(milestoneAction('first_customer', {}, env)).toEqual({ labelKey: 'celebrate.act.new_order', to: '/orders/new' });
    expect(milestoneAction('first_customer', {}, { ...env, pathname: '/orders/new' })).toBeNull();
  });

  it('first fabric: «طلب جديد» only while the shop has no order', () => {
    const env = { pathname: '/inventory', shopHasOrders: false, hasPermission: all };
    expect(milestoneAction('first_fabric', {}, env)?.to).toBe('/orders/new');
    expect(milestoneAction('first_fabric', {}, { ...env, shopHasOrders: true })).toBeNull();
  });

  // seen-ready-made-vertical-task.md, question 5: a ready-made shop's first product, then its first sale.
  it('first product: «بيع جديد» for whoever may sell; the sale outranks it', () => {
    const env = { pathname: '/inventory', shopHasOrders: false, hasPermission: all, ordersOn: false };
    expect(milestoneAction('first_product', {}, env)).toEqual({ labelKey: 'celebrate.act.new_sale', to: '/sales' });
    expect(milestoneAction('first_product', {}, { ...env, hasPermission: none })).toBeNull();
    expect(topMilestone(['first_product', 'first_sale'])).toBe('first_sale');
  });

  it('a shop without orders is never sent to «طلب جديد»', () => {
    const env = { pathname: '/customers', shopHasOrders: false, hasPermission: all, ordersOn: false };
    expect(milestoneAction('first_customer', {}, env)).toBeNull();
    expect(milestoneAction('first_fabric', {}, env)).toBeNull();
  });

  it('first order: «عرض الطلب» opens that order; without its id, no button', () => {
    const env = { pathname: '/orders/new', shopHasOrders: true, hasPermission: all };
    expect(milestoneAction('first_order', { orderId: 'o-1' }, env)).toEqual({
      labelKey: 'celebrate.act.view_order', to: '/orders?highlight=o-1',
    });
    expect(milestoneAction('first_order', {}, env)).toBeNull();
  });

  it('ten orders: «التقارير» for whoever may see them', () => {
    const env = { pathname: '/orders', shopHasOrders: true, hasPermission: all };
    expect(milestoneAction('orders_10', {}, env)?.to).toBe('/reports');
    expect(milestoneAction('orders_10', {}, { ...env, hasPermission: none })).toBeNull();
  });

  it('no button without the permission of the page it opens (roles)', () => {
    const env = { pathname: '/customers', shopHasOrders: false, hasPermission: none };
    expect(milestoneAction('first_customer', {}, env)).toBeNull();
  });

  it('the others have no button', () => {
    const env = { pathname: '/', shopHasOrders: true, hasPermission: all };
    for (const key of ['first_payment', 'first_delivery', 'first_employee', 'first_sale', 'setup_done', 'orders_100'] as const) {
      expect(milestoneAction(key, {}, env)).toBeNull();
    }
  });
});
