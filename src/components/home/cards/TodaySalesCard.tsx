import React from 'react';
import { useTranslation } from 'react-i18next';
import { Wallet } from 'lucide-react';
import { HomeEmpty, HomeSection } from './HomeSection';
import { PriceDisplay } from '../../PriceDisplay';
import type { TodayMoney } from '../useHomeData';

/** «مبيعات اليوم والتحصيل»: net sales (sales less returns) and the money in, by method. */
export function TodaySalesCard({ money }: { money: TodayMoney }) {
  const { t } = useTranslation();
  const methods = Object.entries(money.collected).filter(([, v]) => v !== 0);
  return (
    <HomeSection testId="home-today-sales" title={t('home.today_sales')} icon={<Wallet size={18} className="text-brand" aria-hidden="true" />}>
      <p className="flex items-baseline justify-between gap-3">
        <span className="font-bold text-content-muted">{t('home.net_sales')}</span>
        <span className="text-xl font-black text-content"><PriceDisplay amount={money.netSales} /></span>
      </p>
      <p className="font-bold text-content-muted">{t('home.collected')}</p>
      {methods.length === 0 ? <HomeEmpty>{t('home.nothing_collected')}</HomeEmpty> : (
        <ul className="space-y-1">
          {methods.map(([m, v]) => (
            <li key={m} className="flex items-center justify-between gap-3 text-sm">
              <span className="font-bold text-content">{t(`common.payment_methods.${m}`, m)}</span>
              <span className="font-black text-content"><PriceDisplay amount={v} /></span>
            </li>
          ))}
        </ul>
      )}
    </HomeSection>
  );
}
