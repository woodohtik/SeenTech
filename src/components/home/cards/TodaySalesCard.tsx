import React from 'react';
import { useTranslation } from 'react-i18next';
import { Wallet } from 'lucide-react';
import { ReadingKpi } from '../../readings/ReadingKpi';
import { PriceDisplay } from '../../PriceDisplay';
import type { TodayMoney } from '../useHomeData';

/**
 * «مبيعات اليوم والتحصيل»: net sales (sales less returns) as the number, the
 * money in by method on the line under it (a number card,
 * seen-readings-design-task.md -- the mockup's «كاش 920 · شبكة 1,060»).
 */
export function TodaySalesCard({ money }: { money: TodayMoney }) {
  const { t } = useTranslation();
  const methods = Object.entries(money.collected).filter(([, v]) => v !== 0);
  return (
    <ReadingKpi testId="home-today-sales" title={t('home.today_sales')} icon={<Wallet aria-hidden="true" />}
      value={<PriceDisplay amount={money.netSales} />}
      detail={methods.length === 0 ? t('home.nothing_collected') : (
        <span className="flex flex-wrap gap-x-2">
          {methods.map(([m, v], i) => (
            <span key={m} className="whitespace-nowrap">{i > 0 && <span aria-hidden="true" className="me-2">·</span>}{t(`common.payment_methods.${m}`, m)} <PriceDisplay amount={v} /></span>
          ))}
        </span>
      )} />
  );
}
