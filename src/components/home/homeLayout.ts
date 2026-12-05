/**
 * Which «الرئيسية» a job opens on (seen-reports-by-role-study.md, section 3
 * and phase 3, ف12). By the employee's job (staff.role, a custom role's base
 * too); each card on a page still needs its own permission. Anyone else
 * keeps the shop's page, whose cards follow their permissions (phase 1);
 * the cashier and the tailor start elsewhere (App.tsx) and the cashier has
 * no «الرئيسية» (permissionsMatrix.json).
 */
export type HomeLayout = 'owner' | 'manager' | 'accountant' | 'warehouse';

export function homeLayoutFor(role: string | null | undefined): HomeLayout {
  switch (role) {
    case 'manager':
    case 'branch_manager':
      return 'manager';
    case 'accountant':
      return 'accountant';
    case 'warehouse_manager':
      return 'warehouse';
    default:
      return 'owner';
  }
}
