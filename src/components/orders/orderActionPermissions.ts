/**
 * seen-permissions-audit-2026-12-10-task.md, phase 3: what the order screen
 * offers, by the key the function behind each button asks for -- so a button
 * is never shown to someone the server would refuse.
 */
import type { PermissionKey } from '../../types';

export function orderActionPermissions(has: (key: PermissionKey) => boolean) {
  return {
    /** override_design_approval: orders.edit alone (decision Q4, no role list). */
    designOverride: has('orders.edit'),
    /** create_purchase_order: suppliers.manage, as confirm_purchase_order. */
    buyMaterials: has('suppliers.manage'),
  };
}
