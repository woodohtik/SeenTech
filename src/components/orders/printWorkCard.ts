import type { TFunction } from 'i18next';
import type { Order } from '../../types';
import { WORK_CARD_ELEMENT_ID } from './OrderWorkCard';

/** The workshop's work card for one order (seen-verticals-readiness-task.md Phase 3). Moved as it was from src/components/Orders.tsx. */
export const printWorkCard = async (order: Order, t: TFunction, toastError: (messageOrError: unknown) => void) => {
  try {
    const { printElementDetailed, getConfiguredPaperSize } = await import('../../utils/printManager');
    const res = await printElementDetailed(WORK_CARD_ELEMENT_ID, {
      paperSize: getConfiguredPaperSize('80mm'),
      title: t('orders.work_card_title', 'بطاقة عمل') + ' ' + (order.orderNumber || order.id.slice(-6).toUpperCase()),
    });
    if (!res.ok) toastError(res);
  } catch (e) {
    console.error('[Orders] work card print failed:', e);
    toastError(t('printing.print_failed'));
  }
};
