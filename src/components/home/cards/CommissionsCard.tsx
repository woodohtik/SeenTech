import React from 'react';
import { useTranslation } from 'react-i18next';
import { Coins } from 'lucide-react';
import { HomeEmpty, HomeSection } from './HomeSection';
import { PriceDisplay } from '../../PriceDisplay';

/** «عمولات الخياطين المستحقة للشهر» (section 3.3, item 6): earned this month, by tailor. */
export function CommissionsCard({ commissions }: { commissions: { total: number; byTailor: Array<{ name: string; amount: number }> } }) {
  const { t } = useTranslation();
  return (
    <HomeSection testId="home-commissions" title={t('home.commissions_month')} icon={<Coins size={18} className="text-brand" aria-hidden="true" />}
      action={commissions.total ? <span className="font-black text-content"><PriceDisplay amount={commissions.total} /></span> : undefined}>
      {commissions.byTailor.length === 0 ? <HomeEmpty>{t('home.no_commissions')}</HomeEmpty> : (
        <ul className="space-y-1">
          {commissions.byTailor.map((c) => (
            <li key={c.name} className="flex items-center justify-between gap-3 min-h-11 px-4 py-2 rounded-xl border border-border">
              <span className="font-bold text-content">{c.name}</span>
              <span className="font-black text-content"><PriceDisplay amount={c.amount} /></span>
            </li>
          ))}
        </ul>
      )}
    </HomeSection>
  );
}
