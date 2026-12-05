import React from 'react';
import { useTranslation } from 'react-i18next';
import { Hourglass } from 'lucide-react';
import { HomeSection } from './HomeSection';
import { PriceDisplay } from '../../PriceDisplay';
import type { debtAging } from '../../../utils/accountantReadings';

/** «أعمار الديون» (section 2): what customers owe, by age. */
export function DebtAgingCard({ aging }: { aging: ReturnType<typeof debtAging> }) {
  const { t } = useTranslation();
  const rows: Array<[string, number, string]> = [
    [t('home.aging_30'), aging.upTo30, 'text-content'],
    [t('home.aging_60'), aging.upTo60, 'text-warning'],
    [t('home.aging_over'), aging.over60, 'text-danger'],
  ];
  return (
    <HomeSection testId="home-debt-aging" title={t('home.debt_aging')} icon={<Hourglass size={18} className="text-warning" aria-hidden="true" />}
      action={<span className="font-black text-content"><PriceDisplay amount={aging.total} /></span>}>
      <ul className="space-y-1">
        {rows.map(([label, amount, tone]) => (
          <li key={label} className="flex items-center justify-between gap-3 min-h-11 px-4 py-2 rounded-xl border border-border">
            <span className="font-bold text-content">{label}</span>
            <span className={`font-black ${amount ? tone : 'text-content-muted'}`}><PriceDisplay amount={amount} /></span>
          </li>
        ))}
      </ul>
    </HomeSection>
  );
}
