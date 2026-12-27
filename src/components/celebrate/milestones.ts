import type { PermissionKey } from '../../types';

/**
 * «مبروك» the first time (seen-first-time-celebrations-task.md, question 1). Once per shop: the
 * database keeps which ones it has seen (tenant_milestones, claim_milestone). The words are in the
 * translation files: celebrate.<key>.title / .line.
 */
export const MILESTONE_KEYS = [
  'first_customer', 'first_fabric', 'first_order', 'first_payment', 'first_delivery',
  'first_employee', 'first_sale', 'setup_done', 'orders_10', 'orders_100',
  // A ready-made shop's first product (seen-ready-made-vertical-task.md, question 5).
  'first_product',
] as const;

export type MilestoneKey = (typeof MILESTONE_KEYS)[number];

/** What came with the save: the order to open from «عرض الطلب». */
export interface CelebrationContext { orderId?: string }

/** Several at once: the first of these shows, the rest are kept quiet (question 5). */
const PRIORITY: MilestoneKey[] = [
  'orders_100', 'orders_10', 'first_order', 'first_sale', 'first_delivery', 'first_payment',
  'first_customer', 'first_product', 'first_fabric', 'first_employee', 'setup_done',
];

export function milestoneRank(key: MilestoneKey): number {
  return PRIORITY.indexOf(key);
}

export function topMilestone(keys: MilestoneKey[]): MilestoneKey | null {
  return PRIORITY.find((k) => keys.includes(k)) ?? null;
}

export interface MilestoneAction { labelKey: string; to: string }

interface ActionEnv {
  pathname: string;
  shopHasOrders: boolean;
  hasPermission: (p: PermissionKey) => boolean;
  /** The shop takes orders (a ready-made shop does not): «طلب جديد» only then. */
  ordersOn?: boolean;
}

const onOrderForm = (pathname: string) => pathname.startsWith('/orders/new');

/**
 * The next step's button, or none. Never for a page the person may not open (roles), and not the
 * «طلب جديد» of the order page from the order page itself.
 */
export function milestoneAction(key: MilestoneKey, ctx: CelebrationContext, env: ActionEnv): MilestoneAction | null {
  const newOrder: MilestoneAction = { labelKey: 'celebrate.act.new_order', to: '/orders/new' };
  if (env.ordersOn === false && (key === 'first_customer' || key === 'first_fabric')) return null;
  switch (key) {
    case 'first_customer':
      return !onOrderForm(env.pathname) && env.hasPermission('orders.create') ? newOrder : null;
    case 'first_fabric':
      return !env.shopHasOrders && !onOrderForm(env.pathname) && env.hasPermission('orders.create') ? newOrder : null;
    case 'first_product':
      return env.hasPermission('sales.view') ? { labelKey: 'celebrate.act.new_sale', to: '/sales' } : null;
    case 'first_order':
      return ctx.orderId && env.hasPermission('orders.view')
        ? { labelKey: 'celebrate.act.view_order', to: `/orders?highlight=${encodeURIComponent(ctx.orderId)}` }
        : null;
    case 'orders_10':
      return env.hasPermission('reports.view') ? { labelKey: 'celebrate.act.reports', to: '/reports' } : null;
    default:
      return null;
  }
}
