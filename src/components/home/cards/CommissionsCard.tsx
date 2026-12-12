import React from 'react';
import { useTranslation } from 'react-i18next';
import { Coins } from 'lucide-react';
import { ReadingCard } from '../../readings/ReadingCard';
import { ReadingRows } from '../../readings/ReadingRows';
import { ReadingEmpty } from '../../readings/ReadingEmpty';
import { PriceDisplay } from '../../PriceDisplay';

/** «عمولات الخياطين المستحقة للشهر» (section 3.3, item 6): earned this month, by tailor; the total in the header. */
export function CommissionsCard({ commissions }: { commissions: { total: number; byTailor: Array<{ name: string; amount: number }> } }) {
  const { t } = useTranslation();
  return (
    <ReadingCard testId="home-commissions" title={t('home.commissions_month')} icon={<Coins aria-hidden="true" />}
      total={commissions.total ? <PriceDisplay amount={commissions.total} /> : undefined}>
      {commissions.byTailor.length === 0 ? <ReadingEmpty>{t('home.no_commissions')}</ReadingEmpty> : (
        <ReadingRows rows={commissions.byTailor.map((c) => ({ key: c.name, label: c.name, value: <PriceDisplay amount={c.amount} /> }))} />
      )}
    </ReadingCard>
  );
}
