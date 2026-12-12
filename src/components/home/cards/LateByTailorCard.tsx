import React from 'react';
import { useTranslation } from 'react-i18next';
import { AlarmClock } from 'lucide-react';
import { ReadingCard } from '../../readings/ReadingCard';
import { ReadingRows } from '../../readings/ReadingRows';
import { ReadingBadge } from '../../readings/ReadingBadge';
import { ReadingEmpty } from '../../readings/ReadingEmpty';

/** «المتأخر حسب الخياط»: past their delivery date and not delivered (question 3); late is red (Q3). */
export function LateByTailorCard({ rows, names }: { rows: Array<{ tailorId: string | null; count: number }>; names: ReadonlyMap<string, string> }) {
  const { t } = useTranslation();
  return (
    <ReadingCard testId="home-late-by-tailor" title={t('home.late_by_tailor')} icon={<AlarmClock aria-hidden="true" />} tone="danger">
      {rows.length === 0 ? <ReadingEmpty>{t('home.nothing_late')}</ReadingEmpty> : (
        <ReadingRows rows={rows.map((r) => ({
          key: r.tailorId ?? 'none',
          label: r.tailorId ? names.get(r.tailorId) ?? t('home.no_tailor') : t('home.no_tailor'),
          value: <ReadingBadge tone="danger">{r.count}</ReadingBadge>,
        }))} />
      )}
    </ReadingCard>
  );
}
