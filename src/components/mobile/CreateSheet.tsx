import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Banknote } from 'lucide-react';
import { useQuickTools, type QuickTool } from '../start/quickTools';
import { Sheet, SheetItem } from './Sheet';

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
  if (canKeepShift) out.push({ key: 'cash_movement', icon: Banknote, to: '/sales?do=cash' });
  return out;
}

/**
 * seen-mobile-first-task.md, phase 1, ق3: «+» in the middle of the bottom bar -- everything new, in one
 * sheet. On the phone it takes the place of «الوصول السريع».
 */
export function CreateSheet({ open, onClose, actions }: { open: boolean; onClose: () => void; actions: CreateAction[] }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <Sheet open={open} onClose={onClose} title={t('mobile.create')}>
      {actions.map(({ key, icon: Icon, to }) => (
        <SheetItem key={key} icon={<Icon size={18} />} onClick={() => { onClose(); navigate(to); }}>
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
