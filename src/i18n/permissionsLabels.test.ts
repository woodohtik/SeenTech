import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// seen-superadmin-audit-2026-12-10-task.md, staging trial 12 December: under «51 / 51» on /admin/roles
// the label read «صلاحيات ترفيهية» ("entertainment permissions"); it counts the enabled ones.
const ar = JSON.parse(readFileSync('src/i18n/locales/ar.json', 'utf8'));

describe('the permissions labels in Arabic', () => {
  it('the count is of enabled permissions', () => {
    expect(ar.permissions.enabled_permissions_label).toBe('صلاحيات مفعّلة');
  });
});
