import { describe, expect, test } from 'vitest';
import matrix from '../../shared/permissionsMatrix.json';
import { orderActionPermissions } from './orderActionPermissions';

// seen-permissions-audit-2026-12-10-task.md, phase 3: the order screen shows
// a button only when the function behind it would let the employee through.
//   override_design_approval  orders.edit alone (Q4: the role list is gone)
//   create_purchase_order     suppliers.manage (phase 2)
const roles = matrix.roles as Record<string, string[]>;
const as = (keys: string[]) => orderActionPermissions((k) => keys.includes(k));

describe('orderActionPermissions', () => {
  test('the design override: whoever holds orders.edit, the branch manager included; not the tailor', () => {
    expect(as(roles.branch_manager).designOverride).toBe(true);
    expect(as(roles.manager).designOverride).toBe(true);
    expect(as(roles.tailor).designOverride).toBe(false);
    expect(as(roles.cashier).designOverride).toBe(false);
    // A custom role saved as a tailor, holding orders.edit.
    expect(as(['orders.view', 'orders.edit']).designOverride).toBe(true);
  });

  test('buying the missing materials: suppliers.manage, not inventory.edit alone', () => {
    expect(as(roles.warehouse_manager).buyMaterials).toBe(true);
    expect(as(roles.accountant).buyMaterials).toBe(true);
    expect(as(roles.tailor).buyMaterials).toBe(false);
    expect(as(['inventory.view', 'inventory.edit']).buyMaterials).toBe(false);
  });
});
