import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PackageCheck } from 'lucide-react';
import { StatCard } from '../../ui/StatCard';
import { OrdersListDialog } from './OrdersListDialog';
import type { HomeOrder } from '../../../utils/homeReadings';

/** «تسليمات اليوم»: how many, how many ready; it opens the list. */
export function DueTodayCard({ due }: { due: { orders: HomeOrder[]; ready: number } }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <StatCard id="home-due-today" label={t('home.due_today')} value={String(due.orders.length)}
        icon={<PackageCheck size={20} aria-hidden="true" />} footer={t('home.due_today_ready', { count: due.ready })}
        onClick={due.orders.length ? () => setOpen(true) : undefined} />
      {open && <OrdersListDialog title={t('home.due_today')} orders={due.orders} onClose={() => setOpen(false)} />}
    </>
  );
}
