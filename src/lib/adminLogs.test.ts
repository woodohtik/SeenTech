import { describe, expect, test } from 'vitest';
import { logKind, mapActivityRow, mapLegacyAuditRow, mapSecurityRow, securityActionKey } from './adminLogs';

// seen-superadmin-audit-2026-12-10-task.md, phase 2 items 5-6 (M6, M7).

describe('mapActivityRow', () => {
  test('reads the real columns: occurred_at, tenant_id, staff_name', () => {
    const row = mapActivityRow({ id: 7, occurred_at: '2026-12-10T09:30:00Z', tenant_id: 't1', staff_name: 'أحمد', action: 'open_shift', details: 'x' });
    expect(row).toEqual({ id: '7', occurredAt: '2026-12-10T09:30:00Z', tenantId: 't1', staffName: 'أحمد', action: 'open_shift', details: 'x' });
  });
  test('a row with missing values still has strings (no «INVALID DATE», no undefined)', () => {
    const row = mapActivityRow({ id: 1 });
    expect(row).toMatchObject({ occurredAt: '', tenantId: '', staffName: '', action: '', details: '' });
  });
});

describe('logKind', () => {
  test('a deletion by its name or by DELETE in its details', () => {
    expect(logKind('trash_tenant', '')).toBe('deletion');
    expect(logKind('permanently_delete_tenant', '')).toBe('deletion');
    expect(logKind('tax_invoice_tamper_bypass', 'DELETE on tax_invoices row 5 (لمحل تجريبي)')).toBe('deletion');
  });
  test('the same bypass on an UPDATE is a change, not a deletion', () => {
    expect(logKind('tax_invoice_tamper_bypass', 'UPDATE on tax_invoices row 5')).toBe('update');
  });
  test('sign-in events, subscription events, the rest', () => {
    expect(logKind('saas_logout', '')).toBe('login');
    expect(logKind('saas_password_changed', '')).toBe('login');
    expect(logKind('activate_plan', '')).toBe('billing');
    expect(logKind('extend_trial', '')).toBe('billing');
    expect(logKind('approve_subscription_request', '')).toBe('billing');
    expect(logKind('update_branding', '')).toBe('update');
  });
});

describe('securityActionKey', () => {
  test('a known action has its Arabic key; old free-text actions are mapped too', () => {
    expect(securityActionKey('activate_plan')).toBe('activate_plan');
    expect(securityActionKey('tax_invoice_tamper_bypass')).toBe('tax_invoice_tamper_bypass');
    expect(securityActionKey('Trash tenant')).toBe('trash_tenant');
    expect(securityActionKey('Restore tenant')).toBe('restore_tenant');
  });
  test('an unknown action is «other»', () => {
    expect(securityActionKey('something_new')).toBe('other');
    expect(securityActionKey(null)).toBe('other');
  });
});

test('mapSecurityRow: the kind from the details, the action as a key', () => {
  const row = mapSecurityRow({ id: 3, action: 'tax_invoice_tamper_bypass', details: 'DELETE on tax_invoices', user_email: 'a@b.c', occurred_at: '2026-12-10T10:00:00Z' });
  expect(row).toEqual({ id: 'sec-3', action: 'tax_invoice_tamper_bypass', actionKey: 'tax_invoice_tamper_bypass', kind: 'deletion', details: 'DELETE on tax_invoices', byEmail: 'a@b.c', occurredAt: '2026-12-10T10:00:00Z' });
});

test('mapLegacyAuditRow: an old audit_logs line reads like the security log', () => {
  const row = mapLegacyAuditRow({ id: 9, action: 'Trash tenant', details: 'x', performed_by_email: 'a@b.c', occurred_at: '2026-08-05T10:00:00Z', type: 'security' });
  expect(row).toMatchObject({ id: 'audit-9', actionKey: 'trash_tenant', kind: 'deletion', byEmail: 'a@b.c', occurredAt: '2026-08-05T10:00:00Z' });
});
