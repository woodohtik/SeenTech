import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// seen-live-audit-round2-2026-12-02-task.md, T2: «صاحب العمل (OWNER)» on the staff
// page, «owner» in the staff report, «Owner, Manager...» in the permissions.
describe('role names in Arabic', () => {
  const ar = JSON.parse(readFileSync('src/i18n/locales/ar.json', 'utf8'));
  it('carry no English in brackets', () => {
    for (const [key, v] of Object.entries(ar.permissions.roles as Record<string, { name?: string }>)) {
      if (v && v.name) expect(v.name, key).not.toMatch(/[A-Za-z]/);
    }
  });
  it("the staff report names a role without its own row by the role's name, not its key", () => {
    expect(readFileSync('src/components/Reports.tsx', 'utf8')).toContain('t(`permissions.roles.${s.role}.name`, s.role)');
  });
});
