import { describe, expect, it } from 'vitest';
import { ordersEmpty } from './ordersEmpty';

// seen-full-live-test-2026-12-13-task.md, ت8: an empty «الجارية» said «لا يوجد طلبات… أو لا توجد طلبات مسجلة» and
// «إنشاء أول طلب», in a shop full of finished orders. The words now follow the tab and the filters.
describe('the empty orders list', () => {
  it('«الجارية» empty, finished orders elsewhere: says where they are, and offers a new order', () => {
    expect(ordersEmpty('active', false, true)).toEqual({ title: 'orders.empty.active_title', desc: 'orders.empty.active_desc', action: 'orders.empty.new_order' });
  });
  it('«المنتهية» empty: nothing finished yet, no button', () => {
    expect(ordersEmpty('completed', false, true)).toEqual({ title: 'orders.empty.completed_title', desc: 'orders.empty.completed_desc' });
  });
  it('a search or a filter found nothing: says so', () => {
    expect(ordersEmpty('active', true, true)).toEqual({ title: 'orders.empty.no_match_title', desc: 'orders.empty.no_match_desc' });
  });
  it('a shop with no orders at all: the first order', () => {
    expect(ordersEmpty('active', false, false)).toEqual({ title: 'orders.no_orders_currently', desc: 'orders.empty.none_desc', action: 'orders.create_first_order' });
  });
});
