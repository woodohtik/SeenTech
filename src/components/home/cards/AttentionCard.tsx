import React from 'react';
import { useTranslation } from 'react-i18next';
import { BellRing } from 'lucide-react';
import { HomeEmpty, HomeSection } from './HomeSection';
import { PriceDisplay } from '../../PriceDisplay';
import { dateText } from '../../../lib/dateText';
import type { AttentionItem } from '../attentionReadings';

/**
 * «يحتاج انتباهك» (seen-reports-by-role-study.md, section 3.1 item 5, phase
 * 6a/6c): today's closings over 10 riyals, discounts over 20%, returns,
 * orders sent back for alteration, and the tax return within 10 days.
 */
export function AttentionCard({ items }: { items: AttentionItem[] }) {
  const { t } = useTranslation();
  return (
    <HomeSection testId="home-attention" title={t('home.attention.title')} icon={<BellRing size={18} className={items.length ? 'text-danger' : 'text-brand'} aria-hidden="true" />}>
      {items.length === 0 ? <HomeEmpty>{t('home.attention.none')}</HomeEmpty> : (
        <ul className="space-y-1.5">
          {items.map((i) => (
            <li key={i.key} data-kind={i.kind} className="flex flex-wrap items-center gap-x-3 gap-y-1 min-h-11 px-4 py-2 rounded-xl border border-danger/30 bg-danger/5">
              <Item item={i} />
            </li>
          ))}
        </ul>
      )}
    </HomeSection>
  );
}

function Item({ item: i }: { item: AttentionItem }) {
  const { t } = useTranslation();
  const amount = (n: number) => <span className="ms-auto font-black tabular-nums text-danger"><PriceDisplay amount={n} /></span>;
  switch (i.kind) {
    case 'vat':
      return <span className="font-bold text-content">{t('home.attention.vat', { quarter: i.due.quarter, year: i.due.year, date: dateText(i.due.deadline), count: i.due.daysLeft })}</span>;
    case 'cash':
      return <><span className="font-bold text-content">{t('home.attention.cash', { name: i.staffName })}</span>{amount(i.difference)}</>;
    case 'discount':
      return <><span className="font-bold text-content">{t('home.attention.discount', { number: i.orderNumber, pct: i.pct, name: i.staffName ?? t('home.attention.someone') })}</span>{amount(i.discount)}</>;
    case 'returns':
      return <><span className="font-bold text-content">{t('home.attention.returns', { count: i.count })}</span>{amount(i.total)}</>;
    case 'alteration':
      return <span className="font-bold text-content">{t('home.attention.alteration', { number: i.orderNumber, name: i.tailorName ?? '—' })}{i.reason ? `: ${i.reason}` : ''}</span>;
  }
}
