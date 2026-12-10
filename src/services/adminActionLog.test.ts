import { beforeEach, expect, test, vi } from 'vitest';

const inserted: { table: string; row: Record<string, unknown> }[] = [];
let insertError: { message: string } | null = null;

vi.mock('../lib/supabase/client', () => ({
  supabase: {
    auth: { getUser: async () => ({ data: { user: { id: 'u-1', email: 'admin@seen.test' } } }) },
    from: (table: string) => ({
      insert: async (row: Record<string, unknown>) => {
        inserted.push({ table, row });
        return { error: insertError };
      },
    }),
  },
}));

import { logAdminAction } from './adminActionLog';

beforeEach(() => {
  inserted.length = 0;
  insertError = null;
});

// seen-superadmin-audit-2026-12-10-task.md, phase 2 item 6: the platform team's
// actions go to the one security log, saas_security_logs -- with only its
// columns (a target_tenant_id or type there made every insert fail).
test('writes the action to saas_security_logs, with only that table\'s columns', async () => {
  await logAdminAction('update_branding', 'الاسم: سين');
  expect(inserted).toHaveLength(1);
  expect(inserted[0].table).toBe('saas_security_logs');
  expect(Object.keys(inserted[0].row).sort()).toEqual(['action', 'details', 'occurred_at', 'user_email', 'user_id']);
  expect(inserted[0].row).toMatchObject({ action: 'update_branding', details: 'الاسم: سين', user_id: 'u-1', user_email: 'admin@seen.test' });
});

test('never writes to audit_logs', async () => {
  await logAdminAction('toggle_tenant_status', 'x');
  expect(inserted.some((i) => i.table === 'audit_logs')).toBe(false);
});

test('a failed write does not throw (the action itself already happened)', async () => {
  insertError = { message: 'denied' };
  await expect(logAdminAction('update_platform', 'x')).resolves.toBe(false);
});
