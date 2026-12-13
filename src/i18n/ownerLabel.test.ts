import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { expect, it } from 'vitest';

// seen-full-live-test-2026-12-13-task.md, ت14: the owner was «مدير» under their name in the sidebar
// (common.roles.owner) and «صاحب العمل» in the staff list (permissions.roles.owner.name). One key everywhere.
it('the owner is «صاحب العمل» everywhere, from one key', () => {
  const used = execSync('git grep -l "common.roles.owner" -- src || exit 0', { encoding: 'utf8' }).split('\n').filter((f) => f && !f.endsWith('.test.ts'));
  expect(used).toEqual([]);
  for (const f of ['src/components/Layout.tsx', 'src/components/UserPreferencesMenu.tsx']) {
    expect(readFileSync(f, 'utf8'), f).toContain("t('permissions.roles.owner.name')");
  }
  const ar = JSON.parse(readFileSync('src/i18n/locales/ar.json', 'utf8'));
  expect(ar.permissions.roles.owner.name).toBe('صاحب العمل');
});
