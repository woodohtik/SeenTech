import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Plus } from 'lucide-react';
import { createActionsFor, fromHere } from './CreateSheet';
import { newOrderBackTo } from '../orders/newOrderPath';
import type { QuickTool } from '../start/quickTools';

// seen-mobile-first-task.md, phase 1 (ق3): «+» in the phone's bottom bar holds what «الوصول السريع» holds --
// what makes something new, not a list -- and the cash drawer's movement for one who keeps the shift.
const tool = (key: QuickTool['key'], to?: string): QuickTool => ({ key, icon: Plus, to });

describe('the + sheet', () => {
  it('the quick tools, without «طلبات اليوم»; «عميل جديد» opens its page', () => {
    const out = createActionsFor([tool('new_order', '/orders/new'), tool('today_orders', '/orders?due=today'), tool('new_customer')], false);
    expect(out.map((a) => [a.key, a.to])).toEqual([['new_order', '/orders/new'], ['new_customer', '/customers/new']]);
  });

  it('the drawer\'s movement, only for one who keeps the shift; «الصندوق» opens it', () => {
    expect(createActionsFor([], true).map((a) => a.to)).toEqual(['/sales?do=cash']);
    expect(createActionsFor([], false)).toEqual([]);
    expect(readFileSync('src/components/Sales.tsx', 'utf8')).toContain("get('do') === 'cash'");
  });

  it('«طلب جديد» from «+» goes back, once saved, to the section it was pressed in -- not to «الوصول السريع»', () => {
    const back = (pathname: string) => newOrderBackTo(new URL(fromHere('/orders/new?from=start', pathname), 'http://x').searchParams.get('from'));
    expect(back('/orders')).toBe('/orders');
    expect(back('/orders/123')).toBe('/orders');
    expect(back('/customers')).toBe('/customers');
    expect(back('/sales')).toBe('/sales');
    expect(back('/dashboard')).toBe('/dashboard');
    expect(back('/start')).toBe('/start');
    expect(back('/inventory')).toBe('/orders');
    expect(fromHere('/customers/new', '/orders')).toBe('/customers/new');
    expect(fromHere('/sales?do=cash', '/orders')).toBe('/sales?do=cash');
  });
});
