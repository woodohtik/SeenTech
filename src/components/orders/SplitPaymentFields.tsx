import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '../../lib/utils';
import { NumberField } from '../ui/NumberField';
import { splitParts } from '../../utils/splitPayment';

/**
 * «نقدي + شبكة» (seen-split-payment-task.md, phase 2 b): two money fields under the way to pay. Type the cash and
 * the network is the rest of the amount; type the network and the cash is worked out. Neither passes the amount.
 * The parent keeps the cash only, so when the amount changes the cash stays and the network follows.
 *
 * `tone`: `onBrand` in the new order's money card (white on the brand), `plain` in a window.
 * `tight` (the money card under 800px high): each field's name is inside it, the row 44px, so the card needs no scroll.
 * `autoFocus`: chosen, the cursor goes to «نقدي».
 */
export function SplitPaymentFields({ amount, cash, onCash, idPrefix, tone = 'plain', tight, snug, quiet, autoFocus }: {
  amount: number;
  cash: number;
  onCash: (cash: number) => void;
  idPrefix: string;
  tone?: 'onBrand' | 'plain';
  tight?: boolean;
  /** With `tight`, 42px (the money card under a piece's card, OrderMoneyCard). */
  snug?: boolean;
  /** The line of words under the fields is for a screen reader alone: the card needs its height (no open shift, on the smallest windows). */
  quiet?: boolean;
  autoFocus?: boolean;
}) {
  const { t } = useTranslation();
  const cashRef = useRef<HTMLInputElement>(null);
  const parts = splitParts(amount, cash);
  const total = parts.cash + parts.network;
  useEffect(() => { if (autoFocus) cashRef.current?.focus(); }, [autoFocus]);

  const onBrand = tone === 'onBrand';
  const box = onBrand
    ? 'border-surface/25 bg-surface/10 text-surface focus-within:border-surface focus-within:bg-surface/20 focus-within:ring-2 focus-within:ring-surface/50'
    : 'border-border bg-surface text-content focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/20';
  const nameTone = onBrand ? 'text-white/90' : 'text-content-muted';
  const field = (way: 'cash' | 'network') => {
    const id = `${idPrefix}-split-${way}`;
    const name = t(`common.payment_methods.${way}`);
    const value = way === 'cash' ? parts.cash : parts.network;
    // Typed in either field, what the parent keeps is the cash.
    const set = (n: number | null) => {
      const typed = Math.min(Math.max(n ?? 0, 0), total);
      onCash(way === 'cash' ? typed : Math.round((total - typed) * 100) / 100);
    };
    const input = (
      <NumberField id={id} ref={way === 'cash' ? cashRef : undefined} kind="money" value={value} min={0} max={total} onValueChange={set}
        // The box shows the focus (focus-within): no second ring inside it, which pushed the name against the edge.
        className={cn('min-w-0 bg-transparent text-center text-base font-black outline-none focus-visible:shadow-none', onBrand ? 'placeholder:text-surface/40' : 'placeholder:text-content-subtle',
          tight ? cn('h-full flex-1', snug && 'min-h-0') : 'h-12 w-full')} />
    );
    if (tight) {
      return (
        <div key={way} data-split-field={way} className={cn('flex min-w-0 items-center rounded-xl border', snug ? 'h-[42px]' : 'h-11', box)}>
          <label htmlFor={id} className={cn('shrink-0 ps-2.5 text-sm font-bold', nameTone)}>{name}</label>
          {input}
        </div>
      );
    }
    return (
      <div key={way} data-split-field={way} className="min-w-0">
        <label htmlFor={id} className={cn('mb-1 block text-sm font-bold', nameTone)}>{name}</label>
        <div className={cn('rounded-xl border', box)}>{input}</div>
      </div>
    );
  };
  const hint = parts.network <= 0.005 ? t('orders.split.all_cash')
    : parts.cash <= 0.005 ? t('orders.split.all_network')
    : t('orders.split.total', { amount: total.toFixed(2) });

  return (
    <div data-split-payment="" className="flex min-w-0 flex-col gap-1">
      <div className="grid grid-cols-2 gap-2">{field('cash')}{field('network')}</div>
      <p role="status" className={cn(quiet ? 'sr-only' : 'm-0 text-sm font-semibold leading-5', onBrand ? 'text-white/85' : 'text-content-muted')}>{hint}</p>
    </div>
  );
}

export default SplitPaymentFields;
