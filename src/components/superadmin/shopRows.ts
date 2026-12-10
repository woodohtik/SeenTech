import type { Tenant } from '../../types';
import { endsWithinDays, getSubscriptionInfo, type SubscriptionInfo } from '../../utils/tenantSubscription';
import { duplicateShopIds } from '../../lib/adminShopFlags';

/**
 * A shop on the platform admin's lists, with what the lists show about it
 * (seen-superadmin-audit-2026-12-10-task.md, phase 1 item 10, phase 2 items 1-4).
 */
export interface ShopRow {
  tenant: Tenant;
  info: SubscriptionInfo;
  /** tenants.is_test: «تجربة داخلية», out of every count. */
  isTest: boolean;
  /** «محتمل مكرر»: its name, email or phone is another shop's too. */
  duplicate: boolean;
  /** «باقة مدفوعة بدون دفعة» (get_saas_revenue_report.unpaid_paid_plan). */
  unpaid: boolean;
}

export function buildShopRows(tenants: Tenant[], unpaidIds: string[], now: Date = new Date()): ShopRow[] {
  const live = tenants.filter((t) => !t.trashedAt);
  const dupes = duplicateShopIds(live);
  const unpaid = new Set(unpaidIds);
  return live.map((tenant) => ({
    tenant,
    info: getSubscriptionInfo([], tenant, now),
    isTest: tenant.isTest === true,
    duplicate: dupes.has(tenant.id),
    unpaid: unpaid.has(tenant.id),
  }));
}

export interface ShopFilter {
  search: string;
  /** «إخفاء محلات الاختبار», on by default. */
  hideTest: boolean;
  unpaidOnly: boolean;
}

export function filterShopRows(rows: ShopRow[], f: ShopFilter): ShopRow[] {
  const q = f.search.trim().toLowerCase();
  return rows.filter(({ tenant, isTest, unpaid }) => {
    if (f.hideTest && isTest) return false;
    if (f.unpaidOnly && !unpaid) return false;
    if (!q) return true;
    return (
      (tenant.name ?? '').toLowerCase().includes(q) ||
      (tenant.ownerEmail ?? '').toLowerCase().includes(q) ||
      (tenant.phone ?? '').includes(q)
    );
  });
}

/** The four cards of «إدارة المشتركين»: test shops are not counted. */
export function shopCounts(rows: ShopRow[]): { paid: number; trial: number; endingSoon: number; locked: number } {
  const real = rows.filter((r) => !r.isTest);
  return {
    paid: real.filter((r) => r.info.state === 'paid').length,
    trial: real.filter((r) => r.info.state === 'trial').length,
    endingSoon: real.filter((r) => endsWithinDays(r.info, 3)).length,
    locked: real.filter((r) => r.tenant.subscription_status === 'locked').length,
  };
}
