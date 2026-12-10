/**
 * The platform admin's two logs, read the way the database writes them
 * (seen-superadmin-audit-2026-12-10-task.md, phase 2 items 5-6):
 *  - employee_activity_logs: what the shops' staff did (occurred_at, tenant_id, staff_name)
 *  - saas_security_logs: what the platform team did -- the one security log.
 * The action names stay codes in the database; the screen shows them in
 * Arabic through admin_console.log_actions.<key>.
 */

export interface ActivityRow {
  id: string;
  occurredAt: string;
  tenantId: string;
  staffName: string;
  action: string;
  details: string;
}

type Raw = Record<string, unknown>;
const str = (v: unknown): string => (v === null || v === undefined ? '' : String(v));

export function mapActivityRow(d: Raw): ActivityRow {
  return {
    id: str(d.id),
    occurredAt: str(d.occurred_at),
    tenantId: str(d.tenant_id),
    staffName: str(d.staff_name),
    action: str(d.action),
    details: str(d.details),
  };
}

export type LogKind = 'login' | 'deletion' | 'billing' | 'update';

/** The kind of a security-log line, from its action and -- for a database bypass -- its details. */
export function logKind(action: string | null | undefined, details: string | null | undefined): LogKind {
  const a = (action ?? '').toLowerCase();
  const d = details ?? '';
  if (a.includes('tamper')) return /\bDELETE\b/.test(d) ? 'deletion' : 'update';
  if (/delete|wipe|trash/.test(a) || /\bDELETE\b/.test(d)) return 'deletion';
  if (/login|logout|password|mfa/.test(a)) return 'login';
  if (/plan|trial|subscription|renew|payment/.test(a)) return 'billing';
  return 'update';
}

/** Every action the platform's code and functions write, with its key under admin_console.log_actions. */
export const SECURITY_ACTIONS = [
  'activate_plan',
  'extend_trial',
  'approve_subscription_request',
  'reject_subscription_request',
  'trash_tenant',
  'restore_tenant',
  'permanently_delete_tenant',
  'change_tenant_vertical',
  'toggle_tenant_status',
  'toggle_tenant_assistant',
  'tax_invoice_tamper_bypass',
  'saas_logout',
  'saas_password_changed',
  'update_branding',
  'update_platform',
  'update_referral_program',
  'update_bank_transfer',
  'update_plan',
  'change_saas_user_role',
  'create_global_role',
  'update_global_role',
  'delete_global_role',
  'assistant_settings_updated',
  'assistant_provider_auto_fallback',
  'wipe_tenant_data',
  'delete_test_data',
] as const;

export type SecurityActionKey = (typeof SECURITY_ACTIONS)[number] | 'other';

/** Older lines written before the codes, by their free text. */
const LEGACY: Record<string, SecurityActionKey> = {
  'trash tenant': 'trash_tenant',
  'restore tenant': 'restore_tenant',
  'renew_subscription': 'activate_plan',
  'تحديث دور عام (global role)': 'update_global_role',
  'إنشاء دور عام (global role)': 'create_global_role',
  'حذف دور عام (global role)': 'delete_global_role',
  'تغيير صلاحية موظف saas': 'change_saas_user_role',
};

export function securityActionKey(action: string | null | undefined): SecurityActionKey {
  if (!action) return 'other';
  if ((SECURITY_ACTIONS as readonly string[]).includes(action)) return action as SecurityActionKey;
  return LEGACY[action.toLowerCase()] ?? 'other';
}

export interface SecurityRow {
  id: string;
  action: string;
  actionKey: SecurityActionKey;
  kind: LogKind;
  details: string;
  byEmail: string;
  occurredAt: string;
}

export function mapSecurityRow(d: Raw): SecurityRow {
  const action = str(d.action);
  const details = str(d.details);
  return {
    id: `sec-${str(d.id)}`,
    action,
    actionKey: securityActionKey(action),
    kind: logKind(action, details),
    details,
    byEmail: str(d.user_email),
    occurredAt: str(d.occurred_at),
  };
}

/** An old audit_logs line (read only: nothing new is written there), as a security-log line. */
export function mapLegacyAuditRow(d: Raw): SecurityRow {
  const action = str(d.action);
  const details = str(d.details);
  return {
    id: `audit-${str(d.id)}`,
    action,
    actionKey: securityActionKey(action),
    kind: d.type === 'deletion' ? 'deletion' : logKind(action, details),
    details,
    byEmail: str(d.performed_by_email),
    occurredAt: str(d.occurred_at),
  };
}
