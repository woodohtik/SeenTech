import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarClock } from 'lucide-react';
import { StatCard } from '../../ui/StatCard';
import { UpcomingAppointments, useTodayAppointments } from '../../dashboard/UpcomingAppointments';

/** «مواعيد اليوم»: fittings and measurement visits booked for today; it opens the coming ones. */
export function TodayAppointmentsCard({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation();
  const count = useTodayAppointments(tenantId);
  const [open, setOpen] = useState(false);
  return (
    <>
      <StatCard id="home-today-appointments" label={t('home.today_appointments')} value={String(count)}
        icon={<CalendarClock size={20} aria-hidden="true" />} footer={t('home.show_appointments')} onClick={() => setOpen(true)} />
      {open && <UpcomingAppointments tenantId={tenantId} onClose={() => setOpen(false)} />}
    </>
  );
}
