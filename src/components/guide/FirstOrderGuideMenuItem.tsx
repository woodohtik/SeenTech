import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Route as RouteIcon } from 'lucide-react';
import { useStaff } from '../../contexts/StaffContext';
import { usePermissions } from '../../hooks/usePermissions';
import { SheetItem } from '../mobile/Sheet';
import { restartFirstOrderGuide } from './guideState';
import { useShowcaseShop } from '../../lib/showcaseShop';

/**
 * «دليل أول طلب» in the help menu (seen-first-order-guide-task.md, question 9): starts the guide again from its
 * first step on «الوصول السريع», even in a shop with orders (to learn). For whoever may make an order.
 * `menu`: the account menu on a computer (UserPreferencesMenu); `sheet`: a phone's «المزيد» (MoreSheet).
 */
export default function FirstOrderGuideMenuItem({ variant, onDone }: { variant: 'menu' | 'sheet'; onDone: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { currentStaff } = useStaff();
  const { hasPermission } = usePermissions(currentStaff);
  const showcase = useShowcaseShop(); // «محل عرض» (seen-showcase-shop-task.md): no guide
  if (!currentStaff?.tenantId || !hasPermission('orders.create') || showcase) return null;
  const start = () => {
    onDone();
    restartFirstOrderGuide(currentStaff.tenantId, currentStaff.id);
    navigate('/start');
  };
  if (variant === 'sheet') return <SheetItem icon={<RouteIcon size={18} />} onClick={start}>{t('guide.first_order.menu')}</SheetItem>;
  return (
    <button type="button" onClick={start}
      className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-start text-sm text-content transition-all hover:bg-brand/5 hover:text-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand">
      <RouteIcon size={18} className="text-brand" />
      <span className="flex flex-1 flex-col text-start">
        <span className="font-bold">{t('guide.first_order.menu')}</span>
        <span className="text-sm text-content-muted">{t('guide.first_order.menu_desc')}</span>
      </span>
    </button>
  );
}
