import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import matrix from '../../shared/permissionsMatrix.json';
import { NAVIGATION_CONFIG } from '../../config/navigation';
import { onlyOwnOrders, ownOrdersOf } from './myOrders';

/** seen-role-readings-gaps-task.md, phase 2 (Q4): the tailor sees their own work only. */
describe('the tailor: «طلباتي», and no «العملاء»', () => {
  const orders = [
    { id: 'a1', assigned_tailor_id: 'tailor-a' },
    { id: 'b1', assigned_tailor_id: 'tailor-b' },
    { id: 'n1', assigned_tailor_id: null },
    { id: 'a2', assignedTailorId: 'tailor-a' },
  ];

  it('tailor A does not see tailor B\'s order, nor one given to no one', () => {
    const mine = ownOrdersOf({ id: 'tailor-a', role: 'tailor' });
    expect(onlyOwnOrders(orders, mine).map((o) => o.id)).toEqual(['a1', 'a2']);
    expect(onlyOwnOrders(orders, ownOrdersOf({ id: 'tailor-b', role: 'tailor' })).map((o) => o.id)).toEqual(['b1']);
  });

  it('everyone else keeps the whole list', () => {
    for (const role of ['owner', 'admin', 'manager', 'branch_manager', 'accountant', 'cashier', 'warehouse_manager']) {
      expect(ownOrdersOf({ id: 'x', role })).toBeNull();
      expect(onlyOwnOrders(orders, ownOrdersOf({ id: 'x', role }))).toHaveLength(4);
    }
    expect(ownOrdersOf(null)).toBeNull();
  });

  it('the orders page filters what it loads, and names it «طلباتي»', () => {
    const src = readFileSync('src/components/Orders.tsx', 'utf8');
    expect(src).toContain('const ownOnly = ownOrdersOf(currentStaff);');
    expect(src).toContain('const allOrders = onlyOwnOrders(everyOrder');
    expect(src).toContain("title={ownOnly ? t('orders.mine_title') : t('common.orders')}");
    // Re-applied when the person changes (a PIN switch on a shared device).
    expect(src).toContain('}, [ordersQuery.data, applyOrders]);');
  });

  it('the tailor\'s defaults: no customers page, the measurements in their orders stay', () => {
    const tailor = (matrix.roles as Record<string, string[]>).tailor;
    expect(tailor).not.toContain('customers.view');
    expect(tailor).toEqual(expect.arrayContaining(['orders.view', 'orders.view_details', 'orders.update_status', 'orders.my_work', 'customers.view_measurements']));
  });

  it('the sidebar has no «العملاء» for the tailor', () => {
    const customers = NAVIGATION_CONFIG.find((i) => i.id === 'customers')!;
    expect(customers).toBeTruthy();
    expect(customers.allowedRoles).not.toContain('tailor');
  });
});
