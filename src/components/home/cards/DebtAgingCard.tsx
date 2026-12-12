import React from 'react';
import { useTranslation } from 'react-i18next';
import { Hourglass } from 'lucide-react';
import { ReadingCard } from '../../readings/ReadingCard';
import { ReadingRows } from '../../readings/ReadingRows';
import { PriceDisplay } from '../../PriceDisplay';
import { cn } from '../../../lib/utils';
import type { Aging } from '../moneyReadings';

/**
 * «أعمار الديون» (section 2): what customers owe, by age -- the total in the
 * header, a bar of the three shares (grey, amber, red), and the three rows
 * (seen-readings-design-task.md, after its mockup). Over 60 days is red (Q3).
 */
export function DebtAgingCard({ aging }: { aging: Aging }) {
  const { t } = useTranslation();
  const parts: Array<{ label: string; amount: number; bar: string; text: string }> = [
    { label: t('home.aging_30'), amount: aging.upTo30, bar: 'bg-content-muted/50', text: 'text-content' },
    { label: t('home.aging_60'), amount: aging.upTo60, bar: 'bg-warning', text: 'text-warning' },
    { label: t('home.aging_over'), amount: aging.over60, bar: 'bg-danger', text: 'text-danger' },
  ];
  const sum = parts.reduce((s, p) => s + Math.max(0, p.amount), 0);
  return (
    <ReadingCard testId="home-debt-aging" title={t('home.debt_aging')} icon={<Hourglass aria-hidden="true" />} tone="warning"
      total={<PriceDisplay amount={aging.total} />}>
      {sum > 0 && (
        <div aria-hidden="true" className="mb-2 flex h-2 overflow-hidden rounded-full bg-surface-muted">
          {parts.map((p) => <i key={p.label} className={cn('block h-full', p.bar)} style={{ width: `${(Math.max(0, p.amount) / sum) * 100}%` }} />)}
        </div>
      )}
      <ReadingRows rows={parts.map((p) => ({
        key: p.label,
        label: p.label,
        value: <span className={p.amount ? p.text : 'text-content-muted'}><PriceDisplay amount={p.amount} /></span>,
      }))} />
    </ReadingCard>
  );
}
