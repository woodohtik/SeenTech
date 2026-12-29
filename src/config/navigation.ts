import { type IconName } from '../components/ui/Icon';
import { UserRole } from '../types/supabase';
import matrix from '../shared/permissionsMatrix.json';
import { SALES_PERMISSIONS, isPosOn, salesLabelKey } from '../components/sales/salesSections';

type NavModule = 'pos' | 'orders' | 'inventory' | 'customers' | 'invoicing';

export interface NavItemConfig {
  id: string;
  to: string;
  labelKey: string;
  /** Optional non-localized fallback; nav labels are resolved from `labelKey` at the render site. */
  defaultLabel?: string;
  icon: IconName;
  allowedRoles: Array<UserRole | 'tenant_admin'>;
  permission?: string;
  permissions?: string[];
  group?: 'saas' | 'tenant';
  /**
   * The shop module this section belongs to (tenants.enabled_modules); hidden when it is off.
   * A list: the section shows when any one of them is on.
   */
  module?: NavModule | NavModule[];
  /** Only for these activities (e.g. quotes: furniture); every activity when absent. */
  verticals?: string[];
}

/**
 * The roles a shop section is for: those whose default permissions include
 * its permission (src/shared/permissionsMatrix.json), plus the platform's
 * admins. The permission decides in Layout; this list only follows it
 * (seen-reports-by-role-study.md, ف5: the lists had drifted from it).
 */
function rolesWith(...permissions: string[]): NavItemConfig['allowedRoles'] {
  const roles = matrix.roles as Record<string, string[]>;
  const merchant = Object.keys(roles).filter((r) => permissions.some((p) => roles[r].includes(p)));
  return ['super_admin', 'tenant_admin', ...(merchant as UserRole[])];
}

/**
 * Role Normalization Helper
 * Maps 'tenant_admin' to 'owner'/'admin' and handles role aliases
 */
export function normalizeRole(role: string | null | undefined): UserRole | 'tenant_admin' {
  if (!role) return 'cashier';
  if (role === 'owner' || role === 'admin' || role === 'tenant_admin') {
    return 'tenant_admin';
  }
  return role as UserRole;
}

/**
 * Centralized Navigation Items Definition
 * Every view/tab defines explicit allowedRoles for Role-Based Access Control (RBAC).
 */
export const NAVIGATION_CONFIG: NavItemConfig[] = [
  // ==========================================
  // SaaS Admin Level Navigation
  // ==========================================
  {
    id: 'saas_dashboard',
    to: '/admin/dashboard',
    labelKey: 'saas.cloud_dashboard',
    icon: 'layout-dashboard',
    allowedRoles: ['super_admin', 'support_tech', 'billing_admin'],
    group: 'saas'
  },
  {
    id: 'saas_subscribers',
    to: '/admin/tailors',
    labelKey: 'saas.menu_tenants',
    icon: 'users',
    allowedRoles: ['super_admin', 'support_tech'],
    group: 'saas'
  },

  // ==========================================
  // Tenant Level Navigation
  // ==========================================
  {
    id: 'dashboard',
    to: '/dashboard',
    labelKey: 'common.dashboard',
    icon: 'home',
    allowedRoles: rolesWith('dashboard.view'),
    permission: 'dashboard.view',
    group: 'tenant'
  },
  // «الطلبات» is the shop's daily work: straight under «الرئيسية» (seen-home-order-login-polish-task.md, phase 1).
  // «شغلي» is not a section: a tab inside «الطلبات» (orders/OrdersTabs), for whoever has work.
  {
    id: 'orders',
    module: 'orders',
    to: '/orders',
    labelKey: 'common.orders',
    icon: 'seen-order-tag',
    allowedRoles: rolesWith('orders.view'),
    permission: 'orders.view',
    group: 'tenant'
  },
  {
    // seen-remove-pos-mens-tailoring-task.md, phase 1: the shift, the invoices and the
    // returns serve the orders too, so the section no longer hangs on the selling module
    // -- a shop without it sees the section as «الصندوق والفواتير» (navLabelKey below).
    id: 'sales',
    module: ['pos', 'orders', 'invoicing'],
    to: '/sales',
    labelKey: 'common.sales',
    icon: 'seen-register',
    allowedRoles: rolesWith(...SALES_PERMISSIONS),
    permissions: [...SALES_PERMISSIONS],
    group: 'tenant'
  },
  {
    id: 'quotes',
    module: 'orders',
    to: '/quotes',
    labelKey: 'common.quotes',
    icon: 'file-invoice',
    allowedRoles: rolesWith('orders.view'),
    permission: 'orders.view',
    group: 'tenant',
    verticals: ['furniture', 'specialty_clothing'],
  },
  {
    id: 'customers',
    module: 'customers',
    to: '/customers',
    labelKey: 'common.customers',
    icon: 'seen-measure-book',
    allowedRoles: rolesWith('customers.view'),
    permission: 'customers.view',
    group: 'tenant'
  },
  {
    id: 'inventory',
    module: 'inventory',
    to: '/inventory',
    labelKey: 'common.inventory',
    icon: 'seen-fabric-bolt',
    allowedRoles: rolesWith('inventory.view'),
    permission: 'inventory.view',
    group: 'tenant'
  },
  {
    id: 'suppliers',
    to: '/suppliers',
    labelKey: 'common.suppliers',
    icon: 'truck-delivery',
    allowedRoles: rolesWith('suppliers.manage'),
    permission: 'suppliers.manage',
    group: 'tenant'
  },
  {
    id: 'reports',
    to: '/reports',
    labelKey: 'common.reports',
    icon: 'chart-bar',
    allowedRoles: rolesWith('reports.view', 'reports.inventory'),
    // The warehouse keeper: the stock and suppliers tabs (seen-reports-by-role-study.md, ف4).
    permissions: ['reports.view', 'reports.inventory'],
    group: 'tenant'
  },
  {
    id: 'settings',
    to: '/settings',
    labelKey: 'common.settings',
    icon: 'settings',
    allowedRoles: rolesWith('settings.view'),
    permission: 'settings.view',
    group: 'tenant'
  }
  // «برنامج الإحالة» is not a section: the gift button in the head of «الرئيسية» opens it
  // (home/ReferralButton, seen-home-order-login-polish-task.md, phase 1). Its route keeps its own
  // guard in App.tsx (settings.view).
];

/** A section whose module is off for this shop is hidden -- not before the shop's modules are known. */
export function isNavModuleOn(item: Pick<NavItemConfig, 'module'>, modules: readonly string[]): boolean {
  if (!item.module || modules.length === 0) return true;
  return (Array.isArray(item.module) ? item.module : [item.module]).some((m) => modules.includes(m));
}

/** The section's name for this shop: «المبيعات» is «الصندوق والفواتير» where the selling screen is off. */
export function navLabelKey(item: Pick<NavItemConfig, 'id' | 'labelKey'>, modules: readonly string[]): string {
  return item.id === 'sales' ? salesLabelKey(isPosOn(modules)) : item.labelKey;
}

/**
 * A shop section is shown: its module is on for the shop, it is for the shop's activity, and the person
 * has its permission -- or sees every section (`all`: the owner, the platform's people). The sidebar
 * (Layout) and the phone's bottom bar (mobileTabsFor) ask the same.
 */
export function isNavItemShown(
  item: NavItemConfig, can: (permission: string) => boolean, modules: readonly string[], vertical: string | null | undefined, all = false,
): boolean {
  if (item.group === 'saas' || !isNavModuleOn(item, modules)) return false;
  if (item.verticals && !(vertical && item.verticals.includes(vertical))) return false;
  if (all) return true;
  if (item.permissions) return item.permissions.some(can);
  if (item.permission) return can(item.permission);
  return true;
}

/** A place in the phone's bottom bar or in «المزيد» (seen-mobile-first-task.md). */
export type MobileNavItem = Pick<NavItemConfig, 'id' | 'to' | 'labelKey' | 'icon'>;

/** «شغلي» is no section (a tab inside «الطلبات»), but on the phone it is the tailor's first place. */
export const MY_WORK_TAB: MobileNavItem = { id: 'my_work', to: '/my-work', labelKey: 'page_titles.my_work', icon: 'scissors' };

/** Each role's own order on the phone (ق1); any other role: the sidebar's order. */
const MOBILE_ORDER: Record<string, string[]> = {
  owner: ['dashboard', 'orders', 'customers'],
  admin: ['dashboard', 'orders', 'customers'],
  manager: ['dashboard', 'orders', 'customers'],
  branch_manager: ['dashboard', 'orders', 'customers'],
  cashier: ['orders', 'sales', 'customers'],
  tailor: ['my_work', 'orders'],
  warehouse_manager: ['inventory', 'suppliers', 'reports'],
};
export const MOBILE_TABS_MAX = 3;

/**
 * seen-mobile-first-task.md, ق1: the phone's bottom bar -- the first three sections this person may open,
 * in their role's order and then the sidebar's; «المزيد» holds the other sections they may open.
 */
export function mobileTabsFor(
  role: string | null | undefined, can: (permission: string) => boolean, modules: readonly string[], vertical: string | null | undefined, all = false,
): { tabs: MobileNavItem[]; more: MobileNavItem[] } {
  const shown = NAVIGATION_CONFIG.filter((item) => isNavItemShown(item, can, modules, vertical, all));
  const myWork = can('orders.my_work') && isNavModuleOn({ module: 'orders' }, modules) ? [MY_WORK_TAB] : [];
  const pool: MobileNavItem[] = [...myWork, ...shown];
  const first = MOBILE_ORDER[role ?? ''] ?? [];
  const ranked = [
    ...first.map((id) => pool.find((item) => item.id === id)).filter((item): item is MobileNavItem => !!item),
    ...shown.filter((item) => !first.includes(item.id)),
  ];
  const tabs = ranked.slice(0, MOBILE_TABS_MAX).map(({ id, to, labelKey, icon }) => ({ id, to, labelKey, icon }));
  const more = shown.filter((item) => !tabs.some((tab) => tab.id === item.id)).map(({ id, to, labelKey, icon }) => ({ id, to, labelKey, icon }));
  return { tabs, more };
}

/**
 * Returns filtered navigation items for a specific user role.
 * Role-Based UX Rule: Items without permission are HIDDEN completely from the user.
 */
export function getFilteredNavItems(
  role: string | null | undefined,
  isActingAsSaaS: boolean = false,
  isImpersonatingSaaS: boolean = false
): NavItemConfig[] {
  const normRole = normalizeRole(role);

  return NAVIGATION_CONFIG.filter(item => {
    // SaaS Admin Section
    if (isActingAsSaaS) {
      if (item.group !== 'saas') return false;
      return item.allowedRoles.includes(normRole as any) || item.allowedRoles.includes(role as any);
    }

    // Tenant Section
    if (item.group === 'saas') return false;

    // Super Admin impersonating a tenant gets full tenant access
    if (isImpersonatingSaaS || role === 'super_admin') return true;

    // Return all tenant navigation items so fine-grained permissions (item.permission / item.permissions)
    // dynamically control tab visibility in Layout and Sidebar based on role configuration.
    return true;
  });
}

/**
 * Checks if a user role is allowed to access a specific route path
 */
export function isRouteAllowedForRole(
  path: string, 
  role: string | null | undefined, 
  isImpersonating: boolean = false
): boolean {
  if (!role) return false;
  if (role === 'super_admin' || isImpersonating) return true;

  const normRole = normalizeRole(role);

  // Find matching nav config item for this path
  const matchingItem = NAVIGATION_CONFIG.find(item => {
    if (path === item.to) return true;
    if (path.startsWith(item.to) && item.to !== '/') return true;
    return false;
  });

  if (!matchingItem) {
    // Default open for root/dashboard fallback if role is valid
    return true;
  }

  return (
    matchingItem.allowedRoles.includes(normRole as any) ||
    matchingItem.allowedRoles.includes(role as any) ||
    (normRole === 'tenant_admin' && (matchingItem.allowedRoles.includes('owner') || matchingItem.allowedRoles.includes('admin') || matchingItem.allowedRoles.includes('tenant_admin')))
  );
}
