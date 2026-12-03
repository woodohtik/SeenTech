import type { TFunction } from 'i18next';
import { DEFAULT_ROLES } from '../services/permissionService';

export interface NamedRole {
  roleKey?: string;
  name?: string;
  tenantId?: string | null;
  isDefault?: boolean;
}

/**
 * A role's name for the screen. The built-in roles are shown through their
 * translation key: their stored name (in DEFAULT_ROLES and in the global
 * roles rows seeded from it) is Arabic with English in brackets, «صاحب العمل
 * (Owner)». A role the shop named itself keeps its own name.
 * (seen-live-audit-round3-2026-12-03-task.md M6)
 */
export function roleDisplayName(role: NamedRole, t: TFunction): string {
  const builtIn = role.roleKey ? DEFAULT_ROLES[role.roleKey] : undefined;
  const isBuiltIn = builtIn && (!role.tenantId || role.tenantId === 'system' || role.isDefault || role.name === builtIn.name);
  if (builtIn && isBuiltIn) return t(builtIn.nameKey, builtIn.name.replace(/\s*\([^)]*\)\s*$/, ''));
  return role.name || role.roleKey || '';
}
