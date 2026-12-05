import React from 'react';
import { useTranslation } from 'react-i18next';
import { Clock } from 'lucide-react';
import { HomeEmpty, HomeSection } from './HomeSection';
import { PriceDisplay } from '../../PriceDisplay';
import type { TodayShift } from '../useHomeData';

/** «ورديات اليوم»: open now or opened today, and what each took in. */
export function TodayShiftsCard({ shifts }: { shifts: TodayShift[] }) {
  const { t } = useTranslation();
  return (
    <HomeSection testId="home-today-shifts" title={t('home.today_shifts')} icon={<Clock size={18} className="text-brand" aria-hidden="true" />}>
      {shifts.length === 0 ? <HomeEmpty>{t('home.no_shifts')}</HomeEmpty> : (
        <ul className="space-y-1.5">
          {shifts.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 min-h-11 px-4 py-2 rounded-xl border border-border">
              <span className="font-bold text-content">{s.staffName}</span>
              <span className={s.status === 'open' ? 'text-sm font-black text-success' : 'text-sm font-bold text-content-muted'}>
                {s.status === 'open' ? t('home.shift_open') : t('home.shift_closed')}
              </span>
              <span className="ms-auto text-sm font-bold text-content-muted">{t('home.shift_sales')}: <span className="font-black text-content"><PriceDisplay amount={s.sales} /></span></span>
            </li>
          ))}
        </ul>
      )}
    </HomeSection>
  );
}
