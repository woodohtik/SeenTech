/**
 * The tools of «الوصول السريع» (seen-quick-start-and-no-scroll-order-task.md,
 * phase 1): the day's first presses, each shown only to whoever has its
 * permission in a shop that has its module -- the rules the row above
 * «الرئيسية» had (home/QuickActions, seen-order-flow-customer-first-task.md
 * phase 5), in one place for the screen, its way back and the first page
 * after sign-in.
 */
import type { IconName } from '../ui/Icon';
import { useStaff } from '../../contexts/StaffContext';
import { usePermissions } from '../../hooks/usePermissions';
import { useVerticalConfig } from '../../hooks/useVerticalConfig';
import { isModuleEnabled, legacyOrderStatusFor, sellsReadyMadeOnly } from '../../services/verticalService';
import type { ModuleKey } from '../../types/expansion';
import { homeLayoutFor } from '../home/homeLayout';
import { isPosOn } from '../sales/salesSections';
import { newOrderPath } from '../orders/newOrderPath';

export const START_PATH = '/start';

export interface QuickTool {
  key: 'new_order' | 'new_customer' | 'deliver_order' | 'quick_sale' | 'today_orders' | 'purchase_order' | 'receive_goods'
    | 'new_sale' | 'add_product' | 'stock' | 'shift';
  /** seen-own-icons-task.md: the shop's own icons (design-system/icons), by name. */
  icon: IconName;
  /** Where it goes; without one it opens the short «عميل جديد» window. */
  to?: string;
  /** The number it carries: the orders ready to hand over, or the late ones. */
  live?: 'ready' | 'late';
}

export interface QuickTools {
  tools: QuickTool[];
  canOrder: boolean;
  /** Permissions and the shop's activity are known: the list is final. */
  settled: boolean;
  /** This person's first page is the screen (question 2): two tools or more, and neither a tailor nor an accountant. */
  opensOnStart: boolean;
  /** The shop is known to be without the selling screen (seen-remove-pos-mens-tailoring-task.md, phase 5). */
  posLocked: boolean;
}

export function useQuickTools(): QuickTools {
  const { currentStaff } = useStaff();
  const { hasPermission, loading } = usePermissions(currentStaff ?? null);
  const { modules, isLegacyVertical, workflowStages, capabilities, loading: configLoading } = useVerticalConfig();
  const has = (module: ModuleKey) => modules.length === 0 || isModuleEnabled(modules, module);
  const canOrder = hasPermission('orders.create') && has('orders');
  const seesOrders = hasPermission('orders.view') && has('orders');
  // «جاهز للتسليم»: the men's stage, or the activity's stage that writes it.
  const readyStage = isLegacyVertical || workflowStages.length === 0
    ? 'ready'
    : workflowStages.find((s) => legacyOrderStatusFor(s.stage_key, workflowStages) === 'ready')?.stage_key;
  const role = currentStaff?.role;
  const keeper = homeLayoutFor(role) === 'warehouse' && hasPermission('suppliers.manage');

  // A ready-made shop (seen-ready-made-vertical-task.md, phase 2 item 3): its day is selling and its stock.
  const shop: Array<QuickTool & { show: boolean }> = [
    { key: 'new_sale', icon: 'seen-register', show: hasPermission('sales.view') && has('pos'), to: '/sales' },
    { key: 'add_product', icon: 'hanger', show: hasPermission('inventory.create') && has('inventory'), to: '/inventory?do=add' },
    { key: 'stock', icon: 'seen-fabric-bolt', show: hasPermission('inventory.view') && has('inventory'), to: '/inventory' },
    { key: 'shift', icon: 'clock', show: hasPermission('shifts.manage'), to: '/sales?tab=shifts' },
  ];
  const workshop: Array<QuickTool & { show: boolean }> = [
    // The shop's day, in its order (seen-home-order-login-polish-task.md, decision 1): take the order, hand it
    // over, see what is due and late; a new customer is added inside «طلب جديد» anyway. The digits 1 to 5 follow.
    { key: 'new_order', icon: 'seen-tape-measure', show: canOrder, to: newOrderPath('start') },
    { key: 'deliver_order', icon: 'seen-garment-bag', show: seesOrders && hasPermission('orders.update_status') && !!readyStage, to: `/orders?stage=${readyStage}`, live: 'ready' },
    { key: 'today_orders', icon: 'calendar-event', show: seesOrders, to: '/orders?due=today', live: 'late' },
    { key: 'new_customer', icon: 'user-plus', show: hasPermission('customers.create') && has('customers') },
    { key: 'quick_sale', icon: 'seen-register', show: hasPermission('sales.view') && has('pos'), to: '/sales' },
  ];
  const all: Array<QuickTool & { show: boolean }> = [
    ...(sellsReadyMadeOnly(capabilities) ? shop : workshop),
    { key: 'purchase_order', icon: 'clipboard-list', show: keeper, to: '/suppliers?tab=purchase_orders' },
    { key: 'receive_goods', icon: 'truck-delivery', show: keeper, to: '/suppliers?tab=purchase_orders&po=draft' },
  ];
  const tools = all.filter((tool) => tool.show).map(({ show: _show, ...tool }) => tool);
  const settled = !loading && !configLoading;
  const elsewhere = role === 'tailor' || homeLayoutFor(role) === 'accountant';
  return { tools, canOrder, settled, opensOnStart: settled && !elsewhere && tools.length >= 2, posLocked: settled && !isPosOn(modules) };
}
