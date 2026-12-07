import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ClipboardList, FilePlus2, PackageCheck, ShoppingCart, Truck, UserPlus, type LucideIcon } from 'lucide-react';
import { useStaff } from '../../contexts/StaffContext';
import { useConfirm } from '../../contexts/ConfirmContext';
import { usePermissions } from '../../hooks/usePermissions';
import { useVerticalConfig } from '../../hooks/useVerticalConfig';
import { isModuleEnabled, legacyOrderStatusFor } from '../../services/verticalService';
import type { ModuleKey } from '../../types/expansion';
import { newOrderPath } from '../orders/newOrderPath';
import QuickAddCustomerModal from '../orders/form/QuickAddCustomerModal';

export type QuickActionSet = 'counter' | 'warehouse';

const CARD = 'min-h-14 flex items-center gap-3 rounded-2xl border border-border bg-surface p-3 main-640:p-4 text-start text-sm main-640:text-base font-black text-content shadow-sm hover:border-brand/40 hover:text-brand transition-colors';

/**
 * seen-order-flow-customer-first-task.md, phase 5 (question 6): the day's
 * first presses, a row above the readings of «الرئيسية». The counter's:
 * طلب جديد، عميل جديد، بيع سريع، تسليم طلب. The warehouse keeper's: أمر
 * شراء، استلام بضاعة. Each shows only to whoever has its permission
 * (permissionsMatrix.json), in a shop that has its module.
 */
export function QuickActions({ tenantId, set }: { tenantId: string; set: QuickActionSet }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { confirm } = useConfirm();
  const { currentStaff } = useStaff();
  const { hasPermission } = usePermissions(currentStaff);
  const { modules, isLegacyVertical, workflowStages } = useVerticalConfig();
  const [addingCustomer, setAddingCustomer] = useState(false);
  const has = (module: ModuleKey) => modules.length === 0 || isModuleEnabled(modules, module);
  const canOrder = hasPermission('orders.create') && has('orders');
  // «جاهز للتسليم»: the men's stage, or the activity's stage that writes it.
  const readyStage = isLegacyVertical || workflowStages.length === 0
    ? 'ready'
    : workflowStages.find((s) => legacyOrderStatusFor(s.stage_key, workflowStages) === 'ready')?.stage_key;

  const tools: { key: string; icon: LucideIcon; show: boolean; to?: string; onPress?: () => void }[] = set === 'warehouse' ? [
    { key: 'purchase_order', icon: ClipboardList, show: hasPermission('suppliers.manage'), to: '/suppliers?tab=purchase_orders' },
    { key: 'receive_goods', icon: Truck, show: hasPermission('suppliers.manage'), to: '/suppliers?tab=purchase_orders&po=draft' },
  ] : [
    { key: 'new_order', icon: FilePlus2, show: canOrder, to: newOrderPath('home') },
    { key: 'new_customer', icon: UserPlus, show: hasPermission('customers.create') && has('customers'), onPress: () => setAddingCustomer(true) },
    { key: 'quick_sale', icon: ShoppingCart, show: hasPermission('sales.view') && has('pos'), to: '/sales' },
    { key: 'deliver_order', icon: PackageCheck, show: hasPermission('orders.view') && hasPermission('orders.update_status') && has('orders') && !!readyStage, to: `/orders?stage=${readyStage}` },
  ];
  const shown = tools.filter((tool) => tool.show);
  if (shown.length === 0) return null;

  return (
    <>
      <nav aria-label={t('home.quick.title')} data-testid="home-quick-actions" className="grid grid-cols-2 main-900:grid-cols-4 gap-3">
        {shown.map(({ key, icon: Icon, to, onPress }) => {
          const body = (
            <>
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand"><Icon size={22} aria-hidden="true" /></span>
              <span className="min-w-0 break-words">{t(`home.quick.${key}`)}</span>
            </>
          );
          return to
            ? <Link key={key} to={to} className={CARD}>{body}</Link>
            : <button key={key} type="button" onClick={onPress} className={CARD}>{body}</button>;
        })}
      </nav>
      {addingCustomer && (
        <QuickAddCustomerModal
          tenantId={tenantId}
          forOrder={false}
          onClose={() => setAddingCustomer(false)}
          onAdded={async (customer) => {
            setAddingCustomer(false);
            if (!canOrder) return;
            const yes = await confirm({ description: t('home.quick.order_for_customer', { name: customer.name }), confirmLabel: t('home.quick.new_order'), cancelLabel: t('home.quick.not_now') });
            if (yes) navigate(newOrderPath('home', customer.id));
          }}
        />
      )}
    </>
  );
}

export default QuickActions;
