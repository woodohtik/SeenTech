import React from 'react';
import { useTranslation } from 'react-i18next';
import { Scale } from 'lucide-react';
import { HomeEmpty, HomeSection } from './HomeSection';
import { PriceDisplay } from '../../PriceDisplay';
import { dateText } from '../../../lib/dateText';
import type { flagShiftDifferences } from '../../../utils/accountantReadings';

/** «فروقات الورديات»: the last 7 closings, red past the limit (question 6). */
export function ShiftDifferencesCard({ shifts }: { shifts: ReturnType<typeof flagShiftDifferences> }) {
  const { t } = useTranslation();
  return (
    <HomeSection testId="home-shift-differences" title={t('home.shift_differences')} icon={<Scale size={18} className="text-brand" aria-hidden="true" />}>
      {shifts.length === 0 ? <HomeEmpty>{t('home.no_closed_shifts')}</HomeEmpty> : (
        <ul className="space-y-1.5">
          {shifts.map((s) => (
            <li key={s.id} data-flagged={s.flagged || undefined} className={`flex flex-wrap items-center gap-x-3 gap-y-1 min-h-11 px-4 py-2 rounded-xl border ${s.flagged ? 'border-danger/40 bg-danger/5' : 'border-border'}`}>
              <span className="font-bold text-content">{s.staffName}</span>
              {s.endTime && <span className="text-sm text-content-muted">{dateText(s.endTime)}</span>}
              <span className={`ms-auto font-black tabular-nums ${s.flagged ? 'text-danger' : 'text-content'}`}>{t('home.difference')}: <PriceDisplay amount={s.difference} /></span>
            </li>
          ))}
        </ul>
      )}
    </HomeSection>
  );
}
