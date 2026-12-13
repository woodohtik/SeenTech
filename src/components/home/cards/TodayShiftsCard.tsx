import React from 'react';
import { useTranslation } from 'react-i18next';
import { Clock } from 'lucide-react';
import { ReadingCard } from '../../readings/ReadingCard';
import { ReadingRows } from '../../readings/ReadingRows';
import { ReadingBadge } from '../../readings/ReadingBadge';
import { ReadingEmpty } from '../../readings/ReadingEmpty';
import { PriceDisplay } from '../../PriceDisplay';
import type { TodayShift } from '../useHomeData';

/** «ورديات اليوم»: open now or opened today (a badge), and what each took in at the end. */
export function TodayShiftsCard({ shifts }: { shifts: TodayShift[] }) {
  const { t } = useTranslation();
  return (
    <ReadingCard testId="home-today-shifts" title={t('home.today_shifts')} hint={t('home.shift_sales')} icon={<Clock aria-hidden="true" />}>
      {shifts.length === 0 ? <ReadingEmpty>{t('home.no_shifts')}</ReadingEmpty> : (
        <ReadingRows rows={shifts.map((s) => ({
          key: s.id,
          label: s.staffName,
          meta: <ReadingBadge tone={s.status === 'open' ? 'success' : 'neutral'}>{s.status === 'open' ? t('home.shift_open') : t('home.shift_closed')}</ReadingBadge>,
          value: <PriceDisplay amount={s.sales} />,
        }))} />
      )}
    </ReadingCard>
  );
}
