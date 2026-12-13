import React from 'react';
import { useTranslation } from 'react-i18next';
import { Scale } from 'lucide-react';
import { ReadingCard } from '../../readings/ReadingCard';
import { ReadingRows } from '../../readings/ReadingRows';
import { ReadingEmpty } from '../../readings/ReadingEmpty';
import { dateText } from '../../../lib/dateText';
import { CASH_DIFFERENCE_LIMIT, type flagShiftDifferences } from '../../../utils/accountantReadings';
import { CashDifferenceBadge } from '../../readings/CashDifferenceBadge';

/**
 * «فروقات الورديات»: the last 7 closings (question 6), each a row -- the
 * cashier, the date under, the difference a badge: a shortage («عجز») red,
 * an overage («زيادة») green, a deeper red past the limit, «سليم» at 0
 * (seen-readings-design-task.md, Q3).
 */
export function ShiftDifferencesCard({ shifts }: { shifts: ReturnType<typeof flagShiftDifferences> }) {
  const { t } = useTranslation();
  return (
    <ReadingCard testId="home-shift-differences" title={t('home.shift_differences')} hint={t('home.shift_differences_hint', { limit: CASH_DIFFERENCE_LIMIT })}
      icon={<Scale aria-hidden="true" />}>
      {shifts.length === 0 ? <ReadingEmpty>{t('home.no_closed_shifts')}</ReadingEmpty> : (
        <ReadingRows rows={shifts.map((s) => ({
          key: s.id,
          label: s.staffName,
          meta: s.endTime ? dateText(s.endTime) : undefined,
          value: <CashDifferenceBadge amount={s.difference} flagged={s.flagged} zero={t('readings.sound')} />,
          data: { 'data-flagged': s.flagged ? 'true' : undefined },
        }))} />
      )}
    </ReadingCard>
  );
}
