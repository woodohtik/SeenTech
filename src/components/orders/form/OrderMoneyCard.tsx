import React, { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '../../../lib/utils';
import { PriceDisplay } from '../../PriceDisplay';
import OffersSummary from '../../offers/OffersSummary';
import type { CartOffers } from '../../../lib/offers/offersCart';
import type { TailoringTotals } from '../../../utils/tailoringOrder';
import { PAID_WITH, PAY_STATES } from './paymentMethods';
import { payState } from '../../../utils/paymentStatus';
import { NumberFieldControl } from '../../ui/NumberFieldControl';
import { SplitPaymentFields } from '../SplitPaymentFields';
import { useOrderFit } from './OrderInlinePage';

/**
 * The new order's money (seen-quick-start-and-no-scroll-order-task.md, phase 3
 * item 4), in the card's own colours: the offers, «المجموع», the tax where the
 * shop has one, the discount, «الإجمالي», how it is paid, what is paid now and
 * what is left. The same fields and the same sums as before -- only shorter.
 * How it is paid is two rows (seen-order-invoice-partial-payment-task.md, phase 1): «الحالة», worked out
 * from what is paid, and «دفع بـ» (cash or network) once something is paid. Each row is named for a screen
 * reader (its group's label); on screen the buttons say it, so the card is no taller than it was.
 * «نقدي + شبكة» (seen-split-payment-task.md, phase 2 c): the two parts under «دفع بـ», in the same box as the paid
 * amount, so nothing above them is built again while typing.
 *
 * `tight` (every window under 800px high, and every phone): the lines pair up
 * -- the discount beside the paid amount, the total beside what is left, the
 * four ways to pay in one line -- so the card fits beside the pieces without
 * a scroll of its own. A tall window gets the mockup's one column. The state and «دفع بـ»
 * share one line there, where the four ways to pay were, and take two where the card is too narrow.
 * `dense` (a phone under 700px high): the total and what is left share a line.
 * `snug` (seen-order-measure-inline-task.md: under the piece's card on a window under 830px high): dense, and each
 * field's name is inside it, so the card, with «نقدي + شبكة» showing, needs no scroll at 1366x657.
 */
// [appearance:textfield]: no number arrows over the figure (seen-full-live-test-2026-12-13-task.md, ت1).
const MONEY_INPUT = 'h-12 min-w-0 rounded-xl border border-surface/25 bg-surface/10 px-3 text-center text-base font-black text-surface outline-none placeholder:text-surface/40 focus:border-surface focus:bg-surface/20';

export function OrderMoneyCard({ totals, tax, offers, onToggleOffer, canDiscount, control, paymentMethod, onPaymentMethod, paidAmount, onPaidAmount, paidCash = 0, onPaidCash, tight: tightProp, dense: denseProp, snug, shiftClosed, shiftNotice }: {
  totals: TailoringTotals;
  tax: { enabled: boolean; vatRatePercentage: number };
  offers: CartOffers;
  onToggleOffer: (offerId: string) => void;
  canDiscount: boolean;
  /** The order form's control: the discount and the paid amount are its numbers (0 when empty). */
  control: any;
  /** What the money is paid with: `cash`, `network` or `split` (anything else reads as cash). */
  paymentMethod: string;
  onPaymentMethod: (id: string) => void;
  paidAmount: number;
  /** Sets what is paid now: the state's buttons empty it or fill the total. */
  onPaidAmount: (amount: number) => void;
  /** With `split`: the cash part of what is paid now; the network is the rest. */
  paidCash?: number;
  onPaidCash?: (cash: number) => void;
  tight?: boolean;
  dense?: boolean;
  snug?: boolean;
  /** There is no open shift, said here or over the save: with `snug`, the split's line of words gives it its height. */
  shiftClosed?: boolean;
  /** «ما فيه وردية مفتوحة» with «افتح الوردية», under the paid amount (shift/useShiftGate); nothing when there is nothing to say. */
  shiftNotice?: React.ReactNode;
}) {
  const { t } = useTranslation();
  const tight = tightProp || snug;
  const dense = denseProp || snug;
  const cardRef = useRef<HTMLDivElement>(null);
  // A short order page (the notes in one line under this card): 6px inside, not 8, and rows 4px apart, not 6
  // (golden 23 with «نقدي + شبكة», and the whole order on a 360x640 phone's «الدفع»).
  const { compact: short } = useOrderFit();
  const remaining = totals.total - paidAmount;
  const state = payState(totals.total, paidAmount);
  const paidWith = paymentMethod === 'network' || paymentMethod === 'split' ? paymentMethod : 'cash';
  // The cursor goes to «نقدي» when «نقدي + شبكة» is pressed -- not when the fields come back as the paid amount is typed again.
  const choseSplit = useRef(false);
  useEffect(() => { choseSplit.current = false; });
  const line = 'flex items-center justify-between gap-3 text-sm';
  const name = 'font-medium text-white/90';
  const field = (id: string, label: string, path: string) => (snug ? (
    <div className="flex h-[42px] min-w-0 items-center rounded-xl border border-surface/25 bg-surface/10 focus-within:border-surface focus-within:bg-surface/20 focus-within:ring-2 focus-within:ring-surface/50">
      <label htmlFor={id} className={cn('shrink-0 ps-2.5 text-sm', name)}>{label}</label>
      <NumberFieldControl id={id} control={control} name={path} kind="money" min={0}
        className="h-full min-h-0 w-full min-w-0 flex-1 bg-transparent px-1 text-center text-base font-black text-surface outline-none placeholder:text-surface/40 focus-visible:shadow-none" />
    </div>
  ) : (
    <div className={cn('min-w-0', tight ? 'space-y-1' : 'flex items-center justify-between gap-3')}>
      <label htmlFor={id} className={cn('block truncate text-sm leading-5', name)}>{label}</label>
      <NumberFieldControl id={id} control={control} name={path} kind="money" min={0} className={cn(MONEY_INPUT, tight ? 'w-full' : 'w-32 shrink-0')} />
    </div>
  ));
  const discount = canDiscount && field('order-discount', t('orders.discount_label'), 'discountAmount');
  const paid = field('order-paid', t('orders.fit.paid_now'), 'paidAmount');
  // With tax: «قبل الضريبة» + «الضريبة» = «الإجمالي», whether the price has the tax in it or not (seen-full-live-test-2026-12-13-task.md, م5:
  // «المجموع 150.00، الضريبة 19.57، الإجمالي 150.00» did not add up). Without: «المجموع» as it was.
  const sum = tax.enabled
    ? <><span className={name}>{t('orders.fit.before_tax')}</span> <span className="font-bold"><PriceDisplay amount={totals.subtotal} /></span></>
    : <><span className={name}>{t('orders.fit.subtotal')}</span> <span className="font-bold"><PriceDisplay amount={totals.itemsTotal} /></span></>;
  const vat = tax.enabled && <><span className={name}>{t(tight ? 'orders.fit.vat_short' : 'orders.vat_label')} ({tax.vatRatePercentage}%)</span> <span className="font-bold"><PriceDisplay amount={totals.vat} /></span></>;
  const total = <span className={cn('font-black', dense ? 'text-lg' : tight ? 'text-xl' : 'text-2xl')} data-order-total><PriceDisplay amount={totals.total} /></span>;
  // Red only when something is owed: a zero is not an error (audit finding 14).
  const left = <span className={cn('rounded-lg px-2 py-0.5 text-base font-black', remaining > 0.005 ? 'bg-danger' : 'bg-white/15')} data-order-remaining><PriceDisplay amount={remaining} /></span>;
  const press = (id: string) => {
    if (id === 'unpaid') { onPaidAmount(0); onPaidCash?.(0); }
    else if (id === 'paid') onPaidAmount(Math.round(totals.total * 100) / 100);
    else cardRef.current?.querySelector<HTMLInputElement>('#order-paid')?.focus();
  };
  // Each name is one line, its icon held to it (seen-home-order-login-polish-task.md, phase 2).
  const button = (id: string, pressed: boolean, labelKey: string, Icon: React.ElementType, onClick: () => void, shortKey?: string, extra?: Record<string, string>) => (
    <button key={id} type="button" aria-pressed={pressed} onClick={onClick} {...extra}
      aria-label={shortKey ? t(labelKey) : undefined} title={shortKey ? t(labelKey) : undefined}
      className={cn('flex min-w-0 items-center justify-center rounded-lg text-center text-sm font-bold leading-tight transition-colors', snug ? 'min-h-[38px]' : 'min-h-11', tight ? 'flex-auto px-0.5' : 'px-1',
        pressed ? 'bg-surface text-brand' : 'text-surface hover:bg-surface/10')}>
      <span data-pay-name="" className="inline-flex items-center gap-1.5 whitespace-nowrap">
        {!tight && <Icon size={16} aria-hidden="true" className="shrink-0" />}
        <span>{t(shortKey ?? labelKey)}</span>
      </span>
    </button>
  );
  // 2px round the buttons: the state and «دفع بـ» together are as tall as the four ways to pay were in two lines.
  // Tight: a row where each button is as wide as its own name (2px each side, then stretched to fill), not as the
  // widest (a grid's equal columns): the state and «دفع بـ», five buttons, share one line in the 20rem column, as the
  // four ways to pay did (1366x657: the column ran 37px over when they took two).
  const group = cn('gap-1 rounded-xl bg-surface/10 p-0.5', tight ? 'flex' : 'grid auto-cols-[minmax(max-content,1fr)] grid-flow-col');
  const states = (
    <div role="group" aria-label={t('orders.pay_state.label')} data-pay-states="" className={cn(group, tight && 'grow-[3]')}>
      {PAY_STATES.map((s) => button(s.id, state === s.id, s.labelKey, s.icon, () => press(s.id), s.shortKey, { 'data-pay-state': s.id }))}
    </div>
  );
  const withWhat = paidAmount > 0.005 && (
    <div role="group" aria-label={t('orders.pay_state.paid_with')} data-paid-with="" className={cn(group, tight && 'grow-[2]')}>
      {PAID_WITH.map((m) => button(m.id, paidWith === m.id, m.labelKey, m.icon, () => { choseSplit.current = m.id === 'split'; onPaymentMethod(m.id); }))}
    </div>
  );
  const parts = paidAmount > 0.005 && paidWith === 'split' && onPaidCash && (
    <SplitPaymentFields amount={paidAmount} cash={paidCash} onCash={onPaidCash} idPrefix="order" tone="onBrand" tight={tight} snug={snug} quiet={snug && shiftClosed} autoFocus={choseSplit.current} />
  );

  if (tight) {
    return (
      <div ref={cardRef} data-order-money className={cn('flex shrink-0 flex-col rounded-2xl bg-brand text-white', snug ? cn(short ? 'p-1.5' : 'p-2', shiftClosed || short ? 'gap-1' : 'gap-1.5') : dense ? 'gap-2 p-2.5' : 'gap-2 p-3')}>
        <OffersSummary offers={offers} onToggle={onToggleOffer} tone="onBrand" />
        <div className="flex flex-wrap items-center justify-between gap-x-4 text-sm">
          <span className="flex items-center gap-2">{sum}</span>
          {vat && <span className="flex items-center gap-2">{vat}</span>}
        </div>
        <div className={cn('grid gap-2', canDiscount && (snug ? 'grid-cols-[2fr_3fr]' : 'grid-cols-2'))}>{discount}{paid}</div>
        {shiftNotice}
        {/* The state on one line, what it was paid with on the next (ت2): in one line they were crowded. */}
        <div data-pay-rows="" className={cn('flex flex-col', snug ? 'gap-1' : 'gap-1.5')}>{states}{withWhat}{parts}</div>
        <div className={cn('border-white/20', snug ? 'border-t' : 'border-y', dense ? 'flex flex-wrap items-center justify-between gap-x-3 py-1' : 'grid grid-cols-2 gap-2 py-1.5')}>
          <div className={cn('min-w-0', dense && 'flex items-center gap-2')}><p className="m-0 text-sm font-black leading-5">{t('orders.fit.total')}</p>{total}</div>
          <div className={cn('min-w-0', dense && 'flex items-center gap-2')}><p className={cn('m-0 text-sm leading-5', name)}>{t('orders.remaining_label')}</p>{left}</div>
        </div>
      </div>
    );
  }
  return (
    <div ref={cardRef} data-order-money className="flex flex-col gap-2.5 rounded-2xl bg-brand p-4 text-white">
      <OffersSummary offers={offers} onToggle={onToggleOffer} tone="onBrand" />
      {!tax.enabled && <div className={line}>{sum}</div>}
      {discount}
      {tax.enabled && <div className={line}>{sum}</div>}
      {vat && <div className={line}>{vat}</div>}
      <div className={cn(line, 'border-y border-white/20 py-2')}><span className="text-base font-black">{t('orders.fit.total')}</span>{total}</div>
      {states}
      {/* Always the same box round the field: if «دفع بـ» put it in a new one, the field would be built again and lose the cursor (seen-order-speed-number-fields-task.md, phase 2). */}
      <div className="flex flex-col gap-1">{paid}{withWhat}{parts}</div>
      {shiftNotice}
      <div className={line}><span className={name}>{t('orders.remaining_label')}</span>{left}</div>
    </div>
  );
}

export default OrderMoneyCard;
