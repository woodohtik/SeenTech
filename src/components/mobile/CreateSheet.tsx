import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuickTools, type QuickTool } from '../start/quickTools';
import { Sheet, SheetItem } from './Sheet';
import { Icon } from '../ui/Icon';
import { newOrderPath, type NewOrderFrom } from '../orders/newOrderPath';

/** «+»'s lines: the day's first presses (start/quickTools), and a drawer movement for whoever keeps the shift. */
export interface CreateAction { key: QuickTool['key'] | 'cash_movement'; to: string; icon: QuickTool['icon'] }

/**
 * What «+» offers this person: what «الوصول السريع» offers, less the lists (today's orders is a list, not
 * something new), and a movement in the drawer -- each by its own permission and the shop's module.
 */
export function createActionsFor(tools: QuickTool[], canKeepShift: boolean): CreateAction[] {
  const out: CreateAction[] = tools
    .filter((tool) => tool.key !== 'today_orders')
    .map((tool) => ({ key: tool.key, icon: tool.icon, to: tool.to ?? (tool.key === 'new_customer' ? '/customers/new' : '/') }));
  if (canKeepShift) out.push({ key: 'cash_movement', icon: 'cash-banknote', to: '/sales?do=cash' });
  return out;
}

const FROM: Record<string, NewOrderFrom> = { orders: 'orders', customers: 'customers', sales: 'pos', dashboard: 'home', start: 'start' };

/**
 * «طلب جديد» in «الوصول السريع» says from=start, so a saved order goes back there. «+» is on every page:
 * the order goes back to the section it was pressed in (golden 05: from «الطلبات», back to «الطلبات»).
 */
export function fromHere(to: string, pathname: string): string {
  if (!to.startsWith('/orders/new')) return to;
  return newOrderPath(FROM[pathname.split('/')[1]] ?? 'orders');
}

/**
 * seen-mobile-first-task.md, phase 1, ق3: «+» in the middle of the bottom bar -- everything new, in one
 * sheet. On the phone it takes the place of «الوصول السريع».
 */
export function CreateSheet({ open, onClose, actions }: { open: boolean; onClose: () => void; actions: CreateAction[] }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  return (
    <Sheet open={open} onClose={onClose} title={t('mobile.create')}>
      {actions.map(({ key, icon, to }) => (
        <SheetItem key={key} icon={<Icon name={icon} size={18} />} onClick={() => { onClose(); navigate(fromHere(to, pathname)); }}>
          {key === 'cash_movement' ? t('mobile.cash_movement') : t(`start.tools.${key}.name`)}
        </SheetItem>
      ))}
    </Sheet>
  );
}

/** The person's «+» lines, or none: then there is no «+». */
export function useCreateActions(canKeepShift: boolean): CreateAction[] {
  const { tools } = useQuickTools();
  return createActionsFor(tools, canKeepShift);
}
