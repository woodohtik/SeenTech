import React from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { BellRing } from 'lucide-react';
import { ReadingCard } from '../../readings/ReadingCard';
import { ReadingRows } from '../../readings/ReadingRows';
import { ReadingBadge } from '../../readings/ReadingBadge';
import { ReadingEmpty } from '../../readings/ReadingEmpty';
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
    <ReadingCard testId="home-attention" title={t('home.attention.title')} icon={<BellRing aria-hidden="true" />} tone={items.length ? 'danger' : 'brand'}>
      {items.length === 0 ? <ReadingEmpty>{t('home.attention.none')}</ReadingEmpty> : (
        <ReadingRows rows={items.map((i) => ({ key: i.key, ...row(i, t), data: { 'data-kind': i.kind } }))} />
      )}
    </ReadingCard>
  );
}

/** An item as a row: what it is, and its amount as a red badge (no red box, seen-readings-design-task.md). */
function row(i: AttentionItem, t: TFunction): { label: React.ReactNode; value?: React.ReactNode } {
  const amount = (n: number) => <ReadingBadge tone="danger"><PriceDisplay amount={n} /></ReadingBadge>;
  switch (i.kind) {
    case 'vat':
      return { label: t('home.attention.vat', { quarter: i.due.quarter, year: i.due.year, date: dateText(i.due.deadline), count: i.due.daysLeft }) };
    case 'cash':
      return { label: t('home.attention.cash', { name: i.staffName }), value: amount(i.difference) };
    case 'discount':
      return { label: t('home.attention.discount', { number: i.orderNumber, pct: i.pct, name: i.staffName ?? t('home.attention.someone') }), value: amount(i.discount) };
    case 'returns':
      return { label: t('home.attention.returns', { count: i.count }), value: amount(i.total) };
    case 'alteration':
      return { label: `${t('home.attention.alteration', { number: i.orderNumber, name: i.tailorName ?? '—' })}${i.reason ? `: ${i.reason}` : ''}` };
  }
}
