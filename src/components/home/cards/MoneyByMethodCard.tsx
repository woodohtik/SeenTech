import React from 'react';
import { useTranslation } from 'react-i18next';
import { Wallet } from 'lucide-react';
import { ReadingCard } from '../../readings/ReadingCard';
import { ReadingTable } from '../../readings/ReadingTable';
import { PriceDisplay } from '../../PriceDisplay';
import type { TodayMoney } from '../useHomeData';

const CARD_METHODS = ['network', 'card', 'network_card'];

/**
 * «المبيعات والتحصيل» for the accountant (section 3.3, item 1): today and
 * this month, net sales and the money in by method, with the card total
 * apart under a line -- the figure matched against the bank statement.
 */
export function MoneyByMethodCard({ today, month }: { today: TodayMoney; month: TodayMoney }) {
  const { t } = useTranslation();
  const methods = [...new Set([...Object.keys(today.collected), ...Object.keys(month.collected)])].filter((m) => (today.collected[m] || 0) !== 0 || (month.collected[m] || 0) !== 0);
  const cardTotal = (x: TodayMoney) => CARD_METHODS.reduce((s, m) => s + (x.collected[m] || 0), 0);
  return (
    <ReadingCard testId="home-money-by-method" title={t('home.sales_and_collection')} icon={<Wallet aria-hidden="true" />}>
      <ReadingTable caption={t('home.sales_and_collection')}
        columns={[{ key: 'what', label: t('home.item') }, { key: 'today', label: t('home.today'), numeric: true }, { key: 'month', label: t('home.this_month'), numeric: true }]}
        rows={[
          { key: 'net', cells: { what: t('home.net_sales'), today: <PriceDisplay amount={today.netSales} />, month: <PriceDisplay amount={month.netSales} /> } },
          ...methods.map((m) => ({ key: m, cells: { what: t(`common.payment_methods.${m}`, m), today: <PriceDisplay amount={today.collected[m] || 0} />, month: <PriceDisplay amount={month.collected[m] || 0} /> } })),
        ]}
        total={{ what: t('home.network_total'), today: <PriceDisplay amount={cardTotal(today)} />, month: <PriceDisplay amount={cardTotal(month)} /> }}
        totalData={{ 'data-testid': 'home-network-total' }} />
    </ReadingCard>
  );
}
