import React from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '../../../lib/utils';
import { PriceDisplay } from '../../PriceDisplay';
import OffersSummary from '../../offers/OffersSummary';
import type { CartOffers } from '../../../lib/offers/offersCart';
import type { TailoringTotals } from '../../../utils/tailoringOrder';
import { PAYMENT_METHODS } from './paymentMethods';

/**
 * The new order's money (seen-quick-start-and-no-scroll-order-task.md, phase 3
 * item 4), in the card's own colours: the offers, «المجموع», the tax where the
 * shop has one, the discount, «الإجمالي», how it is paid, what is paid now and
 * what is left. The same fields and the same sums as before -- only shorter.
 *
 * `tight` (every window under 800px high, and every phone): the lines pair up
 * -- the discount beside the paid amount, the total beside what is left, the
 * four ways to pay in one line -- so the card fits beside the pieces without
 * a scroll of its own. A tall window gets the mockup's one column.
 * `dense` (a phone under 700px high): the total and what is left share a line.
 */
const MONEY_INPUT = 'h-12 min-w-0 rounded-xl border border-surface/25 bg-surface/10 px-3 text-center text-base font-black text-surface outline-none placeholder:text-surface/40 focus:border-surface focus:bg-surface/20';

export function OrderMoneyCard({ totals, tax, offers, onToggleOffer, canDiscount, register, paymentMethod, onPaymentMethod, paidAmount, tight, dense, shiftNotice }: {
  totals: TailoringTotals;
  tax: { enabled: boolean; vatRatePercentage: number };
  offers: CartOffers;
  onToggleOffer: (offerId: string) => void;
  canDiscount: boolean;
  register: (path: any) => any;
  paymentMethod: string;
  onPaymentMethod: (id: string) => void;
  paidAmount: number;
  tight?: boolean;
  dense?: boolean;
  /** «ما فيه وردية مفتوحة» with «افتح الوردية», under the paid amount (shift/useShiftGate); nothing when there is nothing to say. */
  shiftNotice?: React.ReactNode;
}) {
  const { t } = useTranslation();
  const remaining = totals.total - paidAmount;
  const line = 'flex items-center justify-between gap-3 text-sm';
  const name = 'font-medium text-white/90';
  const field = (id: string, label: string, path: string) => (
    <div className={cn('min-w-0', tight ? 'space-y-1' : 'flex items-center justify-between gap-3')}>
      <label htmlFor={id} className={cn('block truncate text-sm leading-5', name)}>{label}</label>
      <input id={id} type="number" min="0" step="any" inputMode="decimal" {...register(path)} className={cn(MONEY_INPUT, tight ? 'w-full' : 'w-32 shrink-0')} />
    </div>
  );
  const discount = canDiscount && field('order-discount', t('orders.discount_label'), 'discountAmount');
  const paid = field('order-paid', t('orders.fit.paid_now'), 'paidAmount');
  const sum = <><span className={name}>{t('orders.fit.subtotal')}</span> <span className="font-bold"><PriceDisplay amount={totals.itemsTotal} /></span></>;
  const vat = tax.enabled && <><span className={name}>{t(tight ? 'orders.fit.vat_short' : 'orders.vat_label')} ({tax.vatRatePercentage}%)</span> <span className="font-bold"><PriceDisplay amount={totals.vat} /></span></>;
  const total = <span className={cn('font-black', dense ? 'text-lg' : tight ? 'text-xl' : 'text-2xl')} data-order-total><PriceDisplay amount={totals.total} /></span>;
  // Red only when something is owed: a zero is not an error (audit finding 14).
  const left = <span className={cn('rounded-lg px-2 py-0.5 text-base font-black', remaining > 0.005 ? 'bg-danger' : 'bg-white/15')} data-order-remaining><PriceDisplay amount={remaining} /></span>;
  const methods = (
    // Each name is one line, its icon held to it (seen-home-order-login-polish-task.md, phase 2): the two were the
    // button's own children, so a name on two lines left its icon beside the widest line, far from the words.
    // In one line of four, a column is never narrower than its name.
    <div role="group" aria-label={t('orders.payment_method_label')} className={cn('grid gap-1 rounded-xl bg-surface/10 p-1', tight ? 'auto-cols-[minmax(max-content,1fr)] grid-flow-col' : 'grid-cols-2')}>
      {PAYMENT_METHODS.map((method) => (
        <button key={method.id} type="button" aria-pressed={paymentMethod === method.id} onClick={() => onPaymentMethod(method.id)}
          aria-label={method.shortKey ? t(method.labelKey) : undefined} title={method.shortKey ? t(method.labelKey) : undefined}
          className={cn('flex min-h-11 min-w-0 items-center justify-center rounded-lg px-1 text-center text-sm font-bold leading-tight transition-colors',
            paymentMethod === method.id ? 'bg-surface text-brand' : 'text-surface hover:bg-surface/10')}>
          <span data-pay-name="" className="inline-flex items-center gap-1.5 whitespace-nowrap">
            {!tight && <method.icon size={16} aria-hidden="true" className="shrink-0" />}
            <span>{t(method.shortKey ?? method.labelKey)}</span>
          </span>
        </button>
      ))}
    </div>
  );

  if (tight) {
    return (
      <div data-order-money className={cn('flex flex-col gap-2 rounded-2xl bg-brand text-white', dense ? 'p-2.5' : 'p-3')}>
        <OffersSummary offers={offers} onToggle={onToggleOffer} tone="onBrand" />
        <div className="flex flex-wrap items-center justify-between gap-x-4 text-sm">
          <span className="flex items-center gap-2">{sum}</span>
          {vat && <span className="flex items-center gap-2">{vat}</span>}
        </div>
        <div className={cn('grid gap-2', canDiscount && 'grid-cols-2')}>{discount}{paid}</div>
        {shiftNotice}
        <div className={cn('border-y border-white/20', dense ? 'flex flex-wrap items-center justify-between gap-x-3 py-1' : 'grid grid-cols-2 gap-2 py-1.5')}>
          <div className={cn('min-w-0', dense && 'flex items-center gap-2')}><p className="m-0 text-sm font-black leading-5">{t('orders.fit.total')}</p>{total}</div>
          <div className={cn('min-w-0', dense && 'flex items-center gap-2')}><p className={cn('m-0 text-sm leading-5', name)}>{t('orders.remaining_label')}</p>{left}</div>
        </div>
        {methods}
      </div>
    );
  }
  return (
    <div data-order-money className="flex flex-col gap-2.5 rounded-2xl bg-brand p-4 text-white">
      <OffersSummary offers={offers} onToggle={onToggleOffer} tone="onBrand" />
      <div className={line}>{sum}</div>
      {discount}
      {vat && <div className={line}>{vat}</div>}
      <div className={cn(line, 'border-y border-white/20 py-2')}><span className="text-base font-black">{t('orders.fit.total')}</span>{total}</div>
      {methods}
      {paid}
      {shiftNotice}
      <div className={line}><span className={name}>{t('orders.remaining_label')}</span>{left}</div>
    </div>
  );
}

export default OrderMoneyCard;
