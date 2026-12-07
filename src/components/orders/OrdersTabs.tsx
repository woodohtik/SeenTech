/**
 * The tabs of «الطلبات» (seen-quick-start-and-no-scroll-order-task.md, phase
 * 2): «الجارية», «المنتهية», and «شغلي» for whoever has work
 * (myWork/useHasMyWork). One bar for the two pages: on the orders page the
 * first two switch its list in place and the third opens /my-work; on
 * /my-work the same bar has «شغلي» lit and the first two go back to the
 * orders on their tab. «شغلي»'s content stays its own page.
 */
import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { cn } from '../../lib/utils';
import { useStaff } from '../../contexts/StaffContext';
import { usePermissions } from '../../hooks/usePermissions';
import { useHasMyWork } from '../myWork/useHasMyWork';

export type OrdersTab = 'active' | 'completed' | 'my_work';
export const MY_WORK_PATH = '/my-work';

/** The orders page's address on one of its two lists. */
export function ordersTabPath(tab: 'active' | 'completed'): string {
  return tab === 'completed' ? '/orders?tab=completed' : '/orders';
}

const TAB = 'flex-1 main-640:flex-none inline-flex min-h-11 items-center justify-center px-3 main-640:px-6 rounded-xl font-bold text-sm transition-all whitespace-nowrap';
const look = (on: boolean) => (on ? 'bg-brand text-white shadow-lg shadow-brand/10' : 'text-content-muted hover:bg-surface-muted');

export function OrdersTabs({ active, onSelect }: { active: OrdersTab; onSelect?: (tab: 'active' | 'completed') => void }) {
  const { t } = useTranslation();
  const { currentStaff } = useStaff();
  const { hasPermission } = usePermissions(currentStaff ?? null);
  const myWork = useHasMyWork(currentStaff?.id);
  const lists = hasPermission('orders.view') ? (['active', 'completed'] as const) : [];
  const label = { active: t('orders.active_orders'), completed: t('orders.completed_orders') };
  return (
    <div id="tour-orders-tabs" data-tour="orders-tabs" role="group" aria-label={t('common.orders')} className="flex flex-1 main-640:flex-none bg-surface p-1 rounded-2xl border border-border shadow-sm">
      {lists.map((tab) => (onSelect
        ? <button key={tab} type="button" data-tab={tab} aria-pressed={active === tab} onClick={() => onSelect(tab)} className={cn(TAB, look(active === tab))}>{label[tab]}</button>
        : <Link key={tab} to={ordersTabPath(tab)} data-tab={tab} className={cn(TAB, look(false))}>{label[tab]}</Link>
      ))}
      {(myWork.has || active === 'my_work') && (
        <Link to={MY_WORK_PATH} data-tab="my_work" aria-current={active === 'my_work' ? 'page' : undefined} className={cn(TAB, look(active === 'my_work'))}>{t('my_work.title')}</Link>
      )}
    </div>
  );
}

export default OrdersTabs;
