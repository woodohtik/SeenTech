import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { PLATFORM_ROLES, capOfField, platformCan, tenantFieldsFor, whyNotKey } from './platformPermissions';

// seen-admin-tenant-page-task.md, question 1: one table, read by the page and held here against the
// database's own list, so the buttons and the function can never drift apart.
const sql = readFileSync('supabase/schema/functions/app_platform_tenant_fields.sql', 'utf8');
function dbFields(role: string): string[] {
  const branch = new RegExp(`WHEN '${role}' THEN ARRAY\\[([^\\]]*)\\]`).exec(sql);
  if (!branch) return [];
  return [...branch[1].matchAll(/'(\w+)'/g)].map((m) => m[1]);
}

describe('the platform roles on a shop\'s page', () => {
  it('the four roles, as the team page names them', () => {
    expect(PLATFORM_ROLES).toEqual(['super_admin', 'support_tech', 'billing_admin', 'sales']);
  });

  it('question 1: who edits what', () => {
    expect(tenantFieldsFor('super_admin').sort()).toEqual(['address', 'assistant_daily_limit', 'assistant_enabled', 'city', 'commercial_register', 'is_showcase', 'is_test', 'name', 'national_address', 'phone', 'vat_number']);
    expect(tenantFieldsFor('support_tech').sort()).toEqual(['address', 'city', 'name', 'phone']);
    expect(tenantFieldsFor('billing_admin')).toEqual([]);
    expect(tenantFieldsFor('sales')).toEqual([]);
    expect(tenantFieldsFor(null)).toEqual([]);
  });

  it.each(['super_admin', 'support_tech', 'billing_admin', 'sales'])('%s: the same fields as the database function', (role) => {
    expect(tenantFieldsFor(role).sort()).toEqual(dbFields(role).sort());
  });

  it('every role writes a note; the actions stay the super admin\'s, as in the database today', () => {
    for (const role of PLATFORM_ROLES) expect(platformCan(role, 'note')).toBe(true);
    for (const cap of ['support_login', 'billing', 'disable', 'trash', 'export', 'vertical'] as const) {
      expect(PLATFORM_ROLES.filter((r) => platformCan(r, cap))).toEqual(['super_admin']);
    }
  });

  it('a field names its group, and a refused one its reason', () => {
    expect(capOfField('vat_number')).toBe('edit_legal');
    expect(capOfField('owner_email')).toBeNull();
    expect(whyNotKey('edit_legal')).toBe('saas.tenant_page.why.edit_legal');
  });
});
