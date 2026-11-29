import { type IconName } from '../components/ui/Icon';
import { UserRole } from '../types/supabase';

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
  /** The shop module this section belongs to (tenants.enabled_modules); hidden when it is off. */
  module?: 'pos' | 'orders' | 'inventory' | 'customers';
  /** Only for these activities (e.g. quotes: furniture); every activity when absent. */
  verticals?: string[];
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
    allowedRoles: ['super_admin', 'tenant_admin', 'owner', 'admin', 'manager', 'branch_manager'],
    permission: 'dashboard.view',
    group: 'tenant'
  },
  {
    id: 'sales',
    module: 'pos',
    to: '/sales',
    labelKey: 'common.sales',
    icon: 'monitor',
    allowedRoles: ['super_admin', 'tenant_admin', 'owner', 'admin', 'manager', 'cashier', 'branch_manager'],
    permission: 'sales.view',
    group: 'tenant'
  },
  {
    id: 'orders',
    module: 'orders',
    to: '/orders',
    labelKey: 'common.orders',
    icon: 'shopping-bag',
    allowedRoles: ['super_admin', 'tenant_admin', 'owner', 'admin', 'manager', 'cashier', 'tailor', 'branch_manager'],
    permission: 'orders.view',
    group: 'tenant'
  },
  {
    id: 'quotes',
    module: 'orders',
    to: '/quotes',
    labelKey: 'common.quotes',
    icon: 'file-text',
    allowedRoles: ['super_admin', 'tenant_admin', 'owner', 'admin', 'manager', 'cashier', 'tailor', 'branch_manager'],
    permission: 'orders.view',
    group: 'tenant',
    verticals: ['furniture', 'specialty_clothing'],
  },
  {
    id: 'customers',
    module: 'customers',
    to: '/customers',
    labelKey: 'common.customers',
    icon: 'user-circle',
    allowedRoles: ['super_admin', 'tenant_admin', 'owner', 'admin', 'manager', 'cashier', 'branch_manager'],
    permission: 'customers.view',
    group: 'tenant'
  },
  {
    id: 'inventory',
    module: 'inventory',
    to: '/inventory',
    labelKey: 'common.inventory',
    icon: 'package',
    allowedRoles: ['super_admin', 'tenant_admin', 'owner', 'admin', 'manager', 'warehouse_manager', 'branch_manager'],
    permission: 'inventory.view',
    group: 'tenant'
  },
  {
    id: 'suppliers',
    to: '/suppliers',
    labelKey: 'common.suppliers',
    icon: 'briefcase',
    allowedRoles: ['super_admin', 'tenant_admin', 'owner', 'admin', 'manager', 'accountant'],
    permission: 'suppliers.manage',
    group: 'tenant'
  },
  {
    id: 'reports',
    to: '/reports',
    labelKey: 'common.reports',
    icon: 'bar-chart-3',
    allowedRoles: ['super_admin', 'tenant_admin', 'owner', 'admin', 'manager', 'accountant'],
    permission: 'reports.view',
    group: 'tenant'
  },
  {
    id: 'settings',
    to: '/settings',
    labelKey: 'common.settings',
    icon: 'settings',
    allowedRoles: ['super_admin', 'tenant_admin', 'owner', 'admin'],
    permission: 'settings.view',
    group: 'tenant'
  },
  {
    id: 'referral',
    to: '/referral',
    labelKey: 'referral.title',
    icon: 'seen-riyal',
    allowedRoles: ['super_admin', 'tenant_admin', 'owner', 'admin'],
    permission: 'settings.view',
    group: 'tenant'
  }
];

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
