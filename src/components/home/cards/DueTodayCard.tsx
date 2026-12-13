import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PackageCheck } from 'lucide-react';
import { ReadingKpi } from '../../readings/ReadingKpi';
import { OrdersListDialog } from './OrdersListDialog';
import type { HomeOrder } from '../../../utils/homeReadings';

/** «تسليمات اليوم»: how many, how many ready; it opens the list (a number card, seen-readings-design-task.md). */
export function DueTodayCard({ due }: { due: { orders: HomeOrder[]; ready: number } }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <ReadingKpi id="home-due-today" title={t('home.due_today')} value={String(due.orders.length)}
        icon={<PackageCheck aria-hidden="true" />} detail={t('home.due_today_ready', { count: due.ready })}
        onClick={due.orders.length ? () => setOpen(true) : undefined} />
      {open && <OrdersListDialog title={t('home.due_today')} orders={due.orders} onClose={() => setOpen(false)} />}
    </>
  );
}
