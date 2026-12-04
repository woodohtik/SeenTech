import React from 'react';
import { useTranslation } from 'react-i18next';
import { BadgePercent } from 'lucide-react';
import { cn } from '../../lib/utils';
import { PriceDisplay } from '../PriceDisplay';
import type { CartOffers } from '../../lib/offers/offersCart';

/**
 * seen-promotional-offers-task.md, phase 7: in the order's and the till's
 * money summary, a line per offer applied («عرض: … −150.00») with «بدون
 * عرض» to take it off (question 5), the removed ones to put back, and a
 * light nudge when one more piece would earn an offer.
 */
export default function OffersSummary({ offers, onToggle, tone = 'plain' }: {
  offers: CartOffers;
  onToggle: (offerId: string) => void;
  tone?: 'plain' | 'onBrand';
}) {
  const { t } = useTranslation();
  if (!offers.applied.length && !offers.removed.length && !offers.nudges.length) return null;
  const onBrand = tone === 'onBrand';
  const muted = onBrand ? 'text-white/90' : 'text-content-muted';
  const link = cn('min-h-11 shrink-0 rounded-[8px] px-2 text-sm font-semibold underline-offset-2 hover:underline', onBrand ? 'text-white' : 'text-brand');

  return (
    <div className={cn('space-y-1 border-b pb-2', onBrand ? 'border-white/10' : 'border-border')} aria-label={t('offers_ui.title')}>
      {offers.applied.map((a) => (
        <div key={a.id} className="flex items-center justify-between gap-2 text-sm">
          <span className={cn('flex min-w-0 items-center gap-1 font-medium', onBrand ? 'text-white' : 'text-success')}>
            <BadgePercent size={16} className="shrink-0" />
            <span className="truncate">{t('offers_ui.applied', { name: a.name })}</span>
          </span>
          <span className="flex shrink-0 items-center gap-1">
            <span className="font-bold" dir="ltr">−<PriceDisplay amount={a.amount} /></span>
            <button type="button" className={link} onClick={() => onToggle(a.id)}>{t('offers_ui.without')}</button>
          </span>
        </div>
      ))}
      {offers.removed.map((a) => (
        <div key={a.id} className={cn('flex items-center justify-between gap-2 text-sm', muted)}>
          <span className="min-w-0 truncate line-through">{t('offers_ui.applied', { name: a.name })}</span>
          <button type="button" className={link} onClick={() => onToggle(a.id)}>{t('offers_ui.put_back')}</button>
        </div>
      ))}
      {offers.nudges.map((n) => (
        <p key={n.id} className={cn('text-sm', muted)}>{t('offers_ui.nudge', { name: n.name })}</p>
      ))}
    </div>
  );
}
