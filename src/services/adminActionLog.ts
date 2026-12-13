import { supabase } from '../lib/supabase/client';
import type { SecurityActionKey } from '../lib/adminLogs';

/**
 * One line in the platform's security log for something the platform team
 * did from the browser (seen-superadmin-audit-2026-12-10-task.md, phase 2
 * item 6). Server functions (admin_activate_plan, admin_extend_trial,
 * trash_tenant, ...) log themselves; this is for the rest. audit_logs is
 * no longer written from the platform screens.
 *
 * Only saas_security_logs' own columns: the insert policy wants user_id to be
 * the caller. Returns whether the line was written; never throws.
 */
export async function logAdminAction(action: Exclude<SecurityActionKey, 'other'>, details: string): Promise<boolean> {
  try {
    const { data } = await supabase.auth.getUser();
    const { error } = await supabase.from('saas_security_logs').insert({
      user_id: data.user?.id ?? null,
      user_email: data.user?.email ?? null,
      action,
      details,
      occurred_at: new Date().toISOString(),
    });
    if (error) {
      console.warn('[admin log] not written:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('[admin log] not written:', err);
    return false;
  }
}
