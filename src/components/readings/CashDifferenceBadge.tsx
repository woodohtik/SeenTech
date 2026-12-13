import React from 'react';
import { useTranslation } from 'react-i18next';
import { PriceDisplay } from '../PriceDisplay';
import { ReadingBadge, type BadgeTone } from './ReadingBadge';

/**
 * A cash difference as a badge (seen-readings-design-task.md, Q1/Q3):
 * «عجز 60.00» for a shortage, «زيادة 60.00» for an overage, the amount
 * without its sign; a shortage red, an overage green, and past the limit a
 * deeper red (a ring). Nothing for 0 unless `zero` says what to show.
 */
export function CashDifferenceBadge({ amount, flagged, zero }: { amount: number; flagged: boolean; zero?: React.ReactNode }) {
  const { t } = useTranslation();
  const n = Number(amount) || 0;
  if (n === 0) return zero ? <ReadingBadge tone="success">{zero}</ReadingBadge> : null;
  const short = n < 0;
  const tone: BadgeTone = flagged || short ? 'danger' : 'success';
  return (
    <ReadingBadge tone={tone} className={flagged ? 'font-black ring-1 ring-danger' : undefined}>
      {short ? t('readings.short') : t('readings.over')}&nbsp;<PriceDisplay amount={Math.abs(n)} />
    </ReadingBadge>
  );
}

/**
 * A cashier's (or a week's) differences (Q1): «عجز X» and «زيادة Y» each by
 * its own sum -- never one total that cancels them -- then «N فوق الحد» in
 * red or «سليم» in green.
 */
export function CashSplitBadges({ short, over, flagged }: { short: number; over: number; flagged: number }) {
  const { t } = useTranslation();
  const s = Math.abs(Number(short) || 0);
  const o = Number(over) || 0;
  return (
    <span className="flex flex-wrap items-center justify-end gap-1.5" data-cash-split="">
      {s > 0 && <ReadingBadge tone="danger">{t('readings.short')}&nbsp;<PriceDisplay amount={s} /></ReadingBadge>}
      {o > 0 && <ReadingBadge tone="success">{t('readings.over')}&nbsp;<PriceDisplay amount={o} /></ReadingBadge>}
      {flagged > 0
        ? <ReadingBadge tone="danger">{t('readings.flagged', { count: flagged })}</ReadingBadge>
        : <ReadingBadge tone="success">{t('readings.sound')}</ReadingBadge>}
    </span>
  );
}
