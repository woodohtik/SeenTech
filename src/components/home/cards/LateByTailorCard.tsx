import React from 'react';
import { useTranslation } from 'react-i18next';
import { AlarmClock } from 'lucide-react';
import { HomeEmpty, HomeSection } from './HomeSection';

/** «المتأخر حسب الخياط»: past their delivery date and not delivered (question 3). */
export function LateByTailorCard({ rows, names }: { rows: Array<{ tailorId: string | null; count: number }>; names: ReadonlyMap<string, string> }) {
  const { t } = useTranslation();
  return (
    <HomeSection testId="home-late-by-tailor" title={t('home.late_by_tailor')} icon={<AlarmClock size={18} className="text-danger" aria-hidden="true" />}>
      {rows.length === 0 ? <HomeEmpty>{t('home.nothing_late')}</HomeEmpty> : (
        <ul className="space-y-1.5">
          {rows.map((r) => (
            <li key={r.tailorId ?? 'none'} className="flex items-center justify-between gap-3 min-h-11 px-4 py-2 rounded-xl border border-border">
              <span className="font-bold text-content">{r.tailorId ? names.get(r.tailorId) ?? t('home.no_tailor') : t('home.no_tailor')}</span>
              <span className="font-black text-danger tabular-nums">{r.count}</span>
            </li>
          ))}
        </ul>
      )}
    </HomeSection>
  );
}
