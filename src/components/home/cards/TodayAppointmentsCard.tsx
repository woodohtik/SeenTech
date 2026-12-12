import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarClock } from 'lucide-react';
import { ReadingKpi } from '../../readings/ReadingKpi';
import { UpcomingAppointments, useTodayAppointments } from '../../dashboard/UpcomingAppointments';

/** «مواعيد اليوم»: fittings and measurement visits booked for today; it opens the coming ones (a number card). */
export function TodayAppointmentsCard({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation();
  const count = useTodayAppointments(tenantId);
  const [open, setOpen] = useState(false);
  return (
    <>
      <ReadingKpi id="home-today-appointments" title={t('home.today_appointments')} value={String(count)}
        icon={<CalendarClock aria-hidden="true" />} detail={t('home.show_appointments')} onClick={() => setOpen(true)} />
      {open && <UpcomingAppointments tenantId={tenantId} onClose={() => setOpen(false)} />}
    </>
  );
}
