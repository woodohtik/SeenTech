import React from 'react';
import { useTranslation } from 'react-i18next';
import { Wallet } from 'lucide-react';
import { HomeSection } from './HomeSection';
import { PriceDisplay } from '../../PriceDisplay';
import type { TodayMoney } from '../useHomeData';

const CARD_METHODS = ['network', 'card', 'network_card'];

/**
 * «المبيعات والتحصيل» for the accountant (section 3.3, item 1): today and
 * this month, net sales and the money in by method, with the card total
 * apart -- the figure matched against the bank statement.
 */
export function MoneyByMethodCard({ today, month }: { today: TodayMoney; month: TodayMoney }) {
  const { t } = useTranslation();
  const methods = [...new Set([...Object.keys(today.collected), ...Object.keys(month.collected)])].filter((m) => (today.collected[m] || 0) !== 0 || (month.collected[m] || 0) !== 0);
  const cardTotal = (x: TodayMoney) => CARD_METHODS.reduce((s, m) => s + (x.collected[m] || 0), 0);
  return (
    <HomeSection testId="home-money-by-method" title={t('home.sales_and_collection')} icon={<Wallet size={18} className="text-brand" aria-hidden="true" />}>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-content-muted">
            <th scope="col" className="text-start font-bold py-2" />
            <th scope="col" className="text-end font-bold py-2">{t('home.today')}</th>
            <th scope="col" className="text-end font-bold py-2 ps-3">{t('home.this_month')}</th>
          </tr>
        </thead>
        <tbody>
          <tr className="border-t border-border">
            <th scope="row" className="text-start font-black text-content py-2">{t('home.net_sales')}</th>
            <td className="text-end font-black py-2"><PriceDisplay amount={today.netSales} /></td>
            <td className="text-end font-black py-2 ps-3"><PriceDisplay amount={month.netSales} /></td>
          </tr>
          {methods.map((m) => (
            <tr key={m} className="border-t border-border">
              <th scope="row" className="text-start font-bold text-content py-2">{t(`common.payment_methods.${m}`, m)}</th>
              <td className="text-end py-2"><PriceDisplay amount={today.collected[m] || 0} /></td>
              <td className="text-end py-2 ps-3"><PriceDisplay amount={month.collected[m] || 0} /></td>
            </tr>
          ))}
          <tr className="border-t-2 border-border" data-testid="home-network-total">
            <th scope="row" className="text-start font-black text-brand py-2">{t('home.network_total')}</th>
            <td className="text-end font-black text-brand py-2"><PriceDisplay amount={cardTotal(today)} /></td>
            <td className="text-end font-black text-brand py-2 ps-3"><PriceDisplay amount={cardTotal(month)} /></td>
          </tr>
        </tbody>
      </table>
    </HomeSection>
  );
}
