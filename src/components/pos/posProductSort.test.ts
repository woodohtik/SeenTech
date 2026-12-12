import { describe, expect, it } from 'vitest';
import { sortPosProducts } from './posProductSort';
import type { InventoryItem } from '../../types';

// seen-pos-product-grid-task.md, Q2: the best sellers of the last 30 days first, then the rest by name.
const it_ = (id: string, name: string, price = 10, created_at?: string) => ({ id, name, pricePerUnit: price, created_at }) as InventoryItem;
const items = [it_('a', 'طاقية', 15, '2026-11-01'), it_('b', 'ثوب', 185, '2026-12-01'), it_('c', 'شماغ', 120, '2026-10-01'), it_('d', 'حزام', 70)];
const ids = (xs: InventoryItem[]) => xs.map((x) => x.id);

describe('sortPosProducts', () => {
  it('best sellers first, by quantity sold; the unsold after them by name', () => {
    expect(ids(sortPosProducts(items, 'top', { c: 9, a: 3 }))).toEqual(['c', 'a', 'b', 'd']);
  });
  it('no sales yet: by name', () => {
    expect(ids(sortPosProducts(items, 'top', {}))).toEqual(['b', 'd', 'c', 'a']);
  });
  it('by name', () => {
    expect(ids(sortPosProducts(items, 'name', { c: 9 }))).toEqual(['b', 'd', 'c', 'a']);
  });
  it('newest first; an item without a date last', () => {
    expect(ids(sortPosProducts(items, 'newest', {}))).toEqual(['b', 'a', 'c', 'd']);
  });
  it('by price, lowest first', () => {
    expect(ids(sortPosProducts(items, 'price', {}))).toEqual(['a', 'd', 'c', 'b']);
  });
  it('does not change the list it is given', () => {
    const copy = [...items];
    sortPosProducts(items, 'price', {});
    expect(items).toEqual(copy);
  });
});
