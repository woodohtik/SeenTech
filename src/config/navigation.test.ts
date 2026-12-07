import { describe, expect, it } from 'vitest';
import matrix from '../shared/permissionsMatrix.json';
import { NAVIGATION_CONFIG } from './navigation';

/**
 * seen-reports-by-role-study.md, ف5: a shop section's role list said one thing
 * and its permission another (the reports listed no branch manager, who has
 * reports.view; the home page no accountant, cashier or warehouse). The
 * permission decides (Layout), so the list follows permissionsMatrix.json.
 */
describe('the shop sections follow the permissions', () => {
  const roles = matrix.roles as Record<string, string[]>;
  for (const item of NAVIGATION_CONFIG.filter((i) => i.group === 'tenant')) {
    it(item.id, () => {
      const perms = item.permissions ?? (item.permission ? [item.permission] : []);
      const want = Object.keys(roles).filter((r) => perms.some((p) => roles[r].includes(p))).sort();
      expect(item.allowedRoles.filter((r) => r in roles).sort()).toEqual(want);
      expect(item.allowedRoles).toContain('super_admin');
      expect(item.allowedRoles).toContain('tenant_admin');
    });
  }
});

// seen-quick-start-and-no-scroll-order-task.md, phases 1 and 2.
describe('what is not a section', () => {
  it('«شغلي» is a tab inside «الطلبات», for no role a section of its own', () => {
    expect(NAVIGATION_CONFIG.some((i) => i.id === 'my_work' || i.to === '/my-work')).toBe(false);
  });
  it('«الوصول السريع» is a button above the sections, not one of them', () => {
    expect(NAVIGATION_CONFIG.some((i) => i.to === '/start')).toBe(false);
  });
});
