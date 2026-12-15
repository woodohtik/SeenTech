/**
 * seen-admin-tenant-page-task.md, question 1: what each platform role may do on a shop's page.
 * The table is platformPermissions.json; the database keeps the same field lists
 * (app_platform_tenant_fields) and refuses anything outside them, whatever the page shows.
 */
import table from './platformPermissions.json';

export type PlatformRole = 'super_admin' | 'support_tech' | 'billing_admin' | 'sales';
export type EditCap = 'edit_profile' | 'edit_legal' | 'edit_platform';
export type PlatformCap = EditCap | 'note' | 'support_login' | 'billing' | 'disable' | 'trash' | 'export' | 'vertical';

export const PLATFORM_ROLES = table.roles as PlatformRole[];
const CAPS = table.caps as Record<PlatformRole, PlatformCap[]>;
const GROUPS = table.fieldGroups as Record<EditCap, string[]>;

export function platformCan(role: string | null | undefined, cap: PlatformCap): boolean {
  return !!role && (CAPS[role as PlatformRole] ?? []).includes(cap);
}

/** The shop's fields this role may change from its page. */
export function tenantFieldsFor(role: string | null | undefined): string[] {
  return (Object.keys(GROUPS) as EditCap[]).filter((cap) => platformCan(role, cap)).flatMap((cap) => GROUPS[cap]);
}

/** The edit group a field belongs to; null for one nobody changes here (the owner's email). */
export function capOfField(field: string): EditCap | null {
  return (Object.keys(GROUPS) as EditCap[]).find((cap) => GROUPS[cap].includes(field)) ?? null;
}

/** Why a button or a field is locked, as an i18n key: who may do it. */
export function whyNotKey(cap: PlatformCap): string {
  return `saas.tenant_page.why.${cap}`;
}
