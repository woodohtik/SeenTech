import { describe, expect, it } from 'vitest';
import { PICK_LIMIT, lastOrderByCustomer, orderForPick, phoneNeedle, searchCustomers, searchFilter, type PickCustomer } from './customerPickList';

const c = (id: string, name: string, phone: string, more: Partial<PickCustomer> = {}): PickCustomer => ({ id, name, phone, ...more });

// seen-order-flow-customer-first-task.md, phase 1 (question 4): the newest
// dealings first, twenty of them, and a search by name or mobile for the rest.
describe('the customers offered for a new order', () => {
  it('a mobile is searched by its digits, without the country code or the leading zero', () => {
    expect(phoneNeedle('0551234567')).toBe('551234567');
    expect(phoneNeedle('+966 55 123 4567')).toBe('551234567');
    expect(phoneNeedle('00966551234567')).toBe('551234567');
    expect(phoneNeedle('5512')).toBe('5512');
    expect(phoneNeedle('فهد')).toBeNull();
    expect(phoneNeedle('  ')).toBeNull();
  });

  it('the search sent to the server cannot break out of its filter', () => {
    expect(searchFilter('فهد')).toBe('name.ilike.%فهد%,company_name.ilike.%فهد%');
    expect(searchFilter('0551234567')).toBe('phone.ilike.%551234567%');
    expect(searchFilter('a,b(c)%*"\\')).toBe('name.ilike.%a b c%,company_name.ilike.%a b c%');
    expect(searchFilter(' , ')).toBeNull();
  });

  it('each customer\'s last order is the newest of theirs', () => {
    const last = lastOrderByCustomer([
      { customer_id: 'a', created_at: '2026-11-28T10:00:00Z' },
      { customer_id: 'b', created_at: '2026-11-14T10:00:00Z' },
      { customer_id: 'a', created_at: '2026-10-01T10:00:00Z' },
      { customer_id: null, created_at: '2026-12-01T10:00:00Z' },
    ]);
    expect([...last.entries()]).toEqual([['a', '2026-11-28T10:00:00Z'], ['b', '2026-11-14T10:00:00Z']]);
  });

  it('the newest dealings first, then the newest customers with no order, twenty at most', () => {
    const many = Array.from({ length: 30 }, (_, i) => c(`n${i}`, `عميل ${i}`, '05', { createdAt: `2026-01-${String(i + 1).padStart(2, '0')}` }));
    const list = orderForPick([
      c('old', 'قديم', '05', { lastOrderAt: '2026-10-03', createdAt: '2025-01-01' }),
      c('none', 'بدون', '05', { lastOrderAt: null, createdAt: '2026-12-01' }),
      c('new', 'حديث', '05', { lastOrderAt: '2026-11-28', createdAt: '2025-01-01' }),
      ...many,
    ]);
    expect(list.slice(0, 3).map((x) => x.id)).toEqual(['new', 'old', 'none']);
    expect(list[3].id).toBe('n29');
    expect(list).toHaveLength(PICK_LIMIT);
  });

  it('without a connection the saved list is searched by name, by the organisation\'s name, or by mobile', () => {
    const list = [
      c('1', 'عبدالله القحطاني', '+966551234567'),
      c('2', 'فهد العتيبي', '+966509876543'),
      c('3', 'سالم', '+966560001122', { companyName: 'مؤسسة الأناقة' }),
    ];
    expect(searchCustomers(list, 'فهد').map((x) => x.id)).toEqual(['2']);
    expect(searchCustomers(list, 'الأناقة').map((x) => x.id)).toEqual(['3']);
    expect(searchCustomers(list, '0551234').map((x) => x.id)).toEqual(['1']);
    expect(searchCustomers(list, '')).toHaveLength(3);
    expect(searchCustomers(list, 'غير موجود')).toEqual([]);
  });
});
