import { useTranslation } from 'react-i18next';
import { CreditCard, Landmark, ShoppingBag, SplitSquareHorizontal } from 'lucide-react';
import { cn } from '../../lib/utils';

/**
 * What the rest of an order is paid with in «استكمال الدفع» (moved from Orders.tsx). On delivery
 * «الدفع عند الاستلام» means nothing, and a bank transfer was missing
 * (seen-full-live-test-2026-12-13-task.md, م6). The shop has no list of its own ways to pay, so all three.
 */
export const SETTLE_METHODS = [
  { id: 'cash', labelKey: 'common.payment_methods.cash', icon: ShoppingBag },
  { id: 'network', labelKey: 'common.payment_methods.network', icon: CreditCard },
  { id: 'bank_transfer', labelKey: 'common.payment_methods.bank_transfer', icon: Landmark },
  // seen-split-payment-task.md, phase 2 (d): one payment, part cash and part network.
  { id: 'split', labelKey: 'common.payment_methods.split', icon: SplitSquareHorizontal },
] as const;
export type SettleMethod = typeof SETTLE_METHODS[number]['id'];

export function SettlePaymentMethods({ method, onMethod }: { method: string; onMethod: (id: SettleMethod) => void }) {
  const { t } = useTranslation();
  return (
    <div className="grid grid-cols-2 gap-2">
      {SETTLE_METHODS.map((m) => (
        <button key={m.id} type="button" aria-pressed={method === m.id} onClick={() => onMethod(m.id)}
          className={cn('flex items-center justify-center gap-2 p-3 rounded-xl border-2 transition-all text-sm font-bold whitespace-nowrap',
            method === m.id ? 'border-success bg-[var(--seen-success-bg)] text-success' : 'border-border bg-surface text-content-muted')}>
          <m.icon size={16} aria-hidden="true" />
          {t(m.labelKey)}
        </button>
      ))}
    </div>
  );
}
