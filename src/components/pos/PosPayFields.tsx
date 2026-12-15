import { CreditCard, Banknote, Landmark, Wallet, SplitSquareHorizontal } from 'lucide-react';
import type { TFunction } from 'i18next';
import { cn } from '../../lib/utils';
import { NumberField } from '../ui/NumberField';
import { SplitPaymentFields } from '../orders/SplitPaymentFields';
import type { PosPayWay } from './usePosPayment';

/** seen-split-large-files-task.md: the sale's way to pay and what is paid now, moved as it was from PosPaymentSheet.tsx. */
export function PosPayFields({ t, totalAmount, paymentMethod, setPaymentMethod, paidAmount, setPaidAmount, paidCash, setPaidCash }: {
  t: TFunction<'translation', undefined>;
  totalAmount: number;
  paymentMethod: PosPayWay;
  setPaymentMethod: React.Dispatch<React.SetStateAction<PosPayWay>>;
  paidAmount: number;
  setPaidAmount: React.Dispatch<React.SetStateAction<number>>;
  /** «نقدي + شبكة» (seen-split-payment-task.md, phase 3): the cash part; the network is the rest of what is paid. */
  paidCash: number;
  setPaidCash: (cash: number) => void;
}) {
  return (
    <>
      {/* Payment Method */}
      <div className="bg-surface p-4 rounded-2xl border border-border">
        <label className="block text-sm font-bold text-content mb-3">{t('pos.payment_method')}</label>
        <div className="grid grid-cols-3 gap-2">
          {[
            { id: 'cash', label: t('pos.cash'), icon: Banknote },
            { id: 'network', label: t('pos.card'), icon: CreditCard },
            { id: 'bank_transfer', label: t('pos.bank_transfer'), icon: Landmark },
            { id: 'split', label: t('common.payment_methods.split'), icon: SplitSquareHorizontal },
            { id: 'partial', label: t('pos.partial_credit'), icon: Wallet }
          ].map(method => (
            <button
              key={method.id}
              onClick={() => {
                setPaymentMethod(method.id as PosPayWay);
                if (method.id === 'partial') {
                  setPaidAmount(0);
                } else {
                  setPaidAmount(totalAmount);
                }
              }}
              className={cn(
                "flex flex-col items-center justify-center gap-2 p-3 rounded-xl border transition-all",
                paymentMethod === method.id
                  ? "border-brand bg-brand/5 text-brand font-bold shadow-sm"
                  : "border-border hover:border-brand/50 text-content-muted hover:bg-surface-muted"
              )}
            >
              <method.icon size={20} />
              <span className="text-sm">{method.label}</span>
            </button>
          ))}
        </div>
        {/* What is paid now, typed in cash; the network is the rest (the order's payment window's fields). */}
        {paymentMethod === 'split' && <div className="mt-3"><SplitPaymentFields amount={paidAmount} cash={paidCash} onCash={setPaidCash} idPrefix="pos" autoFocus /></div>}
      </div>
    
      <div className="bg-surface p-4 rounded-2xl border border-border">
        <label className="block text-sm font-bold text-content mb-3">{t('orders.pay_amount_now')}</label>
        <div className="flex items-center bg-surface border border-border rounded-xl overflow-hidden focus-within:ring-2 focus-within:ring-brand/20 focus-within:border-brand transition-all" dir="ltr">
          <button
            type="button"
            onClick={() => setPaidAmount(Math.max(0, paidAmount - 10))}
            aria-label={t('pos.decrease_quantity')}
            className="w-11 h-11 shrink-0 flex items-center justify-center text-content-muted hover:bg-surface-muted hover:text-content transition-colors"
          >-</button>
          <NumberField
            kind="money"
            value={paidAmount}
            onValueChange={(n) => setPaidAmount(n ?? 0)}
            className="w-full min-w-0 flex-1 bg-transparent border-none outline-none focus:ring-0 p-4 font-black text-2xl text-center tabular-nums"
          />
          <button
            type="button"
            onClick={() => setPaidAmount(Math.min(totalAmount, paidAmount + 10))}
            aria-label={t('pos.increase_quantity')}
            className="w-11 h-11 shrink-0 flex items-center justify-center text-content-muted hover:bg-surface-muted hover:text-content transition-colors"
          >+</button>
        </div>
      </div>
    </>
  );
}
